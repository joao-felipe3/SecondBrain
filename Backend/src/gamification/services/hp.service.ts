import { Injectable } from '@nestjs/common';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { CharacterState } from '../schemas/character-state.schema';
import { GameLedgerService, HP_SETTLE } from './game-ledger.service';
import { tasksOnBoard } from './tasks-on-board';
import type { GameSettings } from '../game-settings.types';
import { gameStatus } from '../rules/character-snapshot.util';
import { activeModifiers } from '../rules/active-modifiers';
import { applyModifiers } from '../rules/reward-modifiers';
import { addDays, deadlineDay, localDayKey, noonOf, normalizeTzOffset } from '../rules/game-days.util';
import {
  dayPenalty,
  daysToSettle,
  graceDays,
  lastActionUntil,
  type DayPenalty,
} from '../rules/hp-rules.util';
import { AbsenceCalendar } from '../../shared/absence/absence-calendar.service';
import type { AbsentDays, DaySpan } from '../../shared/absence/absence.util';
import { withUnusedGap } from '../rules/unused-days.util';

const keyOf = (userId: string, day: string) => `hp.day:${userId}:${day}`;

/**
 * Acerto do HP (item 4), sob demanda: a cada leitura do snapshot, os dias fechados ainda não acertados são avaliados e
 * cada dia com motivo vira no máximo uma perda leve (chave `hp.day:<usuário>:<dia>`, então nunca duplica). Pausado,
 * desligado ou sem penalidades: nada é perdido e os dias passam como acertados (voltar a ligar não cobra o passado).
 */
@Injectable()
export class HpService {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly absences: AbsenceCalendar,
  ) {}

  /** Marca até ontem como acertado, sem perdas (início do jogo, pausa, penalidades desligadas, volta da pausa). */
  async forgiveUntilYesterday(userId: string, now: Date = new Date()): Promise<void> {
    const state = await this.ledger.getState(userId);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const extra = state.extra ?? {};
    await this.ledger.setExtra(userId, {
      hpSettledThrough: addDays(today, -1),
      ...(extra.startedDay ? {} : { startedDay: today }),
    });
  }

  /** Acerta os dias pendentes; devolve quantas perdas foram lançadas. `known`: o estado, se quem chama já o leu. */
  async settle(
    userId: string,
    settings: GameSettings,
    now: Date = new Date(),
    known?: CharacterState,
  ): Promise<number> {
    const state = known ?? (await this.ledger.getState(userId));
    const extra = state.extra ?? {};
    const settled = typeof extra.hpSettledThrough === 'string' ? extra.hpSettledThrough : null;
    const active = gameStatus(settings) === 'active' && settings.penaltiesEnabled !== false;
    if (!settled || !active) {
      const yesterday = addDays(localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes)), -1);
      // já esquecido até ontem: gravar o mesmo de novo a cada leitura só custaria tempo
      if (settled !== yesterday || !extra.startedDay) await this.forgiveUntilYesterday(userId, now);
      return 0;
    }

    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const today = localDayKey(now, tz);
    const days = daysToSettle(settled, today);
    if (!days.length) return 0;

    const absent = withUnusedGap(await this.absences.excused(userId), extra.lastVisitDay, today);
    const penalties = await this.penaltiesOf(userId, days, settings, state, absent);
    const modifiers = activeModifiers(settings);

    let losses = 0;
    for (const [day, penalty] of penalties) {
      const key = keyOf(userId, day);
      const { reward, applied } = applyModifiers(
        { xp: 0, coins: 0, hp: penalty.hp, explanation: penalty.explanation },
        { source: 'hp-change', dayKey: day, seed: key },
        modifiers,
      );
      if (reward.hp >= 0) continue;
      const result = await this.ledger.record({
        userId,
        kind: 'hp-change',
        deltas: { hp: reward.hp },
        idempotencyKey: key,
        dayKey: day,
        occurredAt: noonOf(day),
        source: { event: HP_SETTLE },
        explanation: reward.explanation,
        modifiers: applied,
      });
      if (result) losses += 1;
    }
    await this.ledger.setExtra(userId, { hpSettledThrough: days[days.length - 1] });
    return losses;
  }

  /**
   * Um período de ausência marcado depois: devolve a vida que aqueles dias tiraram, e a dos dias logo depois que só
   * perderam porque a graça tinha acabado nele. Devolve quanto voltou.
   */
  async refund(userId: string, settings: GameSettings, { from, to }: DaySpan): Promise<number> {
    const state = await this.ledger.getState(userId);
    const settled = state.extra?.hpSettledThrough;
    if (typeof settled !== 'string') return 0;
    const lost = await this.ledger.standingLosses(userId, from, settled);
    if (!lost.length) return 0;
    const absent = await this.absences.excused(userId);
    const affected = addDays(to, graceDays(Number(settings.hpGraceHours ?? 48)) + 1);
    const after = lost.map(({ day }) => day).filter((day) => day > to && day <= affected);
    const stillDue = after.length
      ? await this.penaltiesOf(userId, after, settings, state, absent)
      : new Map<string, DayPenalty>();
    for (const { day } of lost) {
      if (day > affected || stillDue.has(day)) continue;
      await this.ledger.revert(userId, keyOf(userId, day), 'Dia de ausência: a vida perdida voltou');
    }
    // a vida tem piso e teto: o que voltou é a diferença, e não a soma das perdas
    return (await this.ledger.getState(userId)).hp - state.hp;
  }

  /** Os dias, entre os pedidos (em ordem), que têm motivo para perda. */
  private async penaltiesOf(
    userId: string,
    days: string[],
    settings: GameSettings,
    state: CharacterState,
    absent: AbsentDays,
  ): Promise<Map<string, DayPenalty>> {
    const first = days[0];
    const last = days[days.length - 1];
    const before = await this.ledger.lastActionDayBefore(userId, first);
    const actionDays = [
      ...(before ? [before] : []),
      ...(await this.ledger.actionDays(userId, first, last)),
    ];
    const openDeadlinesByDay = await this.openDeadlines(days, normalizeTzOffset(state.tzOffsetMinutes));
    const startedDay = state.extra?.startedDay;
    const penalties = new Map<string, DayPenalty>();
    for (const day of days) {
      const penalty = dayPenalty(
        {
          day,
          lastActionDay: lastActionUntil(actionDays, day),
          startedDay: typeof startedDay === 'string' ? startedDay : first,
          openDeadlineDays: openDeadlinesByDay.get(day) ?? [],
        },
        Number(settings.hpGraceHours ?? 48),
        Number(settings.hpLossPerDay ?? 5),
        absent,
      );
      if (penalty) penalties.set(day, penalty);
    }
    return penalties;
  }

  /** Para cada dia, os dias de prazo das tarefas que estavam abertas nele. */
  private async openDeadlines(days: string[], tz: number): Promise<Map<string, string[]>> {
    const first = days[0];
    const last = days[days.length - 1];
    const rows = (await this.tasks.find({
      dueUntil: {
        until: noonOf(addDays(last, 1)),
        openOrTouchedSince: noonOf(addDays(first, -1)),
      },
    })) as unknown as Array<Record<string, unknown>>;

    const map = new Map<string, string[]>();
    for (const task of await tasksOnBoard(rows, this.projects)) {
      const due = deadlineDay(task.deadline, tz);
      if (!due) continue;
      const closedOn = task.isConcluded ? localDayKey(task.statusUpdatedAt as Date, tz) : null;
      for (const day of days) {
        if (due >= day) continue;
        if (closedOn && closedOn <= day) continue;
        map.set(day, [...(map.get(day) ?? []), due]);
      }
    }
    return map;
  }
}
