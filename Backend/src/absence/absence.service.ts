import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { isValidObjectId } from 'mongoose';
import { FreshStartService } from '../cognitive/services/fresh-start.service';
import { addDays, deadlineDay, diffDays, localDayKey } from '../gamification/rules/game-days.util';
import { COMEBACK_AFTER_DAYS, unusedGap } from '../gamification/rules/unused-days.util';
import { CharacterService } from '../gamification/services/character.service';
import { ConsistencyService } from '../gamification/services/consistency.service';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { HpService } from '../gamification/services/hp.service';
import { isDayKey } from '../routine/routine.util';
import { AbsenceCalendar, type AbsenceView } from '../shared/absence/absence-calendar.service';
import { daysOf, type AbsenceKind, type DaySpan } from '../shared/absence/absence.util';
import { AppChangesService } from '../shared/app-changes/app-changes.service';
import { shortDay } from '../shared/text/labels';
import { userIdOr } from '../shared/user/default-user';
import type { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { TasksWriteService } from '../tasks/services/workflow';
import type { ComebackDto, MarkAbsenceDto } from './absence.dto';

const RULE_VERSION = 1;
const MAX_DAYS = 366;
const NOT_FOUND = 'Este período não existe mais.';

/** A volta que ainda espera resposta. */
export interface Comeback extends DaySpan {
  /** Dias em que o app não foi aberto, ou uma ausência marcada que acabou. */
  reason: AbsenceKind;
}

export interface Restored {
  hp: number;
  /** De quantos dias ficou a sequência recuperada, ou `null` se ela não mudou. */
  streak: number | null;
}

export interface AbsencesView {
  periods: AbsenceView[];
  comeback: Comeback | null;
  restored?: Restored;
}

function restoredText({ hp, streak }: Restored): string {
  const parts = [
    ...(hp ? [`${hp} de vida`] : []),
    ...(streak ? [`a sequência de ${streak} ${streak === 1 ? 'dia' : 'dias'}`] : []),
  ];
  return `${parts.join(' e ')} ${hp ? 'voltaram' : 'voltou'}`;
}

/** Modo ausência e a volta depois de sumir (Fase 17B, itens 22 e 23). Quem consulta os dias é o `AbsenceCalendar`. */
@Injectable()
export class AbsenceService {
  constructor(
    private readonly calendar: AbsenceCalendar,
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
    private readonly hp: HpService,
    private readonly consistency: ConsistencyService,
    private readonly changes: AppChangesService,
    private readonly tasks: TaskRepository,
    private readonly writer: TasksWriteService,
    private readonly freshStart: FreshStartService,
  ) {}

  async view(userId: string): Promise<AbsencesView> {
    const [periods, state] = await Promise.all([
      this.calendar.list(userId),
      this.ledger.getState(userId),
    ]);
    return { periods, comeback: (state.extra?.comeback as Comeback | undefined) ?? null };
  }

  async mark(
    userId: string,
    { from, to, tzOffsetMinutes }: MarkAbsenceDto,
    now: Date = new Date(),
  ): Promise<AbsencesView> {
    if (!isDayKey(from) || !isDayKey(to)) throw new BadRequestException('Este dia não existe.');
    if (to < from) throw new BadRequestException('O último dia vem antes do primeiro.');
    if (daysOf({ from, to }) > MAX_DAYS) {
      throw new BadRequestException('Um período vai até um ano.');
    }
    if (from < addDays(localDayKey(now, tzOffsetMinutes), -MAX_DAYS)) {
      throw new BadRequestException('Só dá para marcar dias do último ano.');
    }
    await this.calendar.add(userId, { from, to }, 'away');
    return this.withRestored(userId, { from, to }, 'away', now);
  }

  /** "Voltei antes": hoje já conta. */
  async end(
    userId: string,
    id: string,
    tzOffsetMinutes: number,
    now: Date = new Date(),
  ): Promise<AbsencesView> {
    const period = await this.periodOf(userId, id);
    const today = localDayKey(now, tzOffsetMinutes);
    if (today < period.from || today > period.to) {
      throw new ConflictException('Esta ausência não está valendo hoje.');
    }
    const yesterday = addDays(today, -1);
    if (period.from === today) await this.calendar.remove(userId, id);
    else await this.calendar.endOn(userId, id, yesterday);
    if (diffDays(period.from, today) >= COMEBACK_AFTER_DAYS) {
      await this.askAbout(userId, { from: period.from, to: yesterday, reason: 'away' });
    }
    return this.view(userId);
  }

  async remove(userId: string, id: string): Promise<AbsencesView> {
    await this.calendar.remove(userId, (await this.periodOf(userId, id)).id);
    return this.view(userId);
  }

  /** O app foi aberto. Quem sumiu por 3 dias ou voltou de uma ausência ganha a tela da volta. */
  async visit(userId: string, tzOffsetMinutes: number, now: Date = new Date()): Promise<AbsencesView> {
    const today = localDayKey(now, tzOffsetMinutes);
    const last = (await this.ledger.getState(userId)).extra?.lastVisitDay;
    if (typeof last === 'string' && last >= today) return this.view(userId);
    if (typeof last !== 'string') {
      await this.ledger.setExtra(userId, { lastVisitDay: today });
      return this.view(userId);
    }

    const away = await this.calendar.away(userId);
    const gap = unusedGap(last, today);
    const stopped = !!gap && daysOf(gap) - away.count(gap.from, gap.to) >= COMEBACK_AFTER_DAYS;
    // antes da visita: sem o dia da última, só o período guardado diz que esses dias não cobram
    if (stopped) await this.calendar.add(userId, gap, 'unused');
    await this.ledger.setExtra(userId, { lastVisitDay: today });
    if (stopped) {
      await this.askAbout(userId, { ...gap, reason: 'unused' });
      return this.withRestored(userId, gap, 'unused', now);
    }
    const ended = away.spans.find(
      (span) => span.to >= last && span.to < today && daysOf(span) >= COMEBACK_AFTER_DAYS,
    );
    if (ended) await this.askAbout(userId, { ...ended, reason: 'away' });
    return this.view(userId);
  }

  async comeBack(userId: string, body: ComebackDto, now: Date = new Date()): Promise<AbsencesView> {
    const { comeback } = await this.view(userId);
    if (!comeback) throw new ConflictException('Esta volta já foi respondida.');
    const { focusTaskIds, archiveTaskIds, tzOffsetMinutes } = body;
    const today = localDayKey(now, tzOffsetMinutes);
    if (body.moves.some(({ to }) => to && (!isDayKey(to) || to < today))) {
      throw new BadRequestException('Escolha um dia de hoje em diante.');
    }

    const becameAway = body.wasAway && comeback.reason === 'unused';
    if (becameAway) await this.calendar.add(userId, comeback, 'away');

    const wanted = new Map(body.moves.map(({ taskId, to }) => [taskId, to ?? null]));
    const open = await this.openTasks(userId, [...wanted.keys(), ...focusTaskIds]);
    for (const task of open) {
      const due = deadlineDay(task.deadline, tzOffsetMinutes);
      // foco vencido passa para hoje
      const to = focusTaskIds.includes(task.id)
        ? due && due < today
          ? today
          : undefined
        : wanted.get(task.id);
      if (to === undefined || to === due) continue;
      const deadline = to
        ? new Date(Date.parse(`${to}T12:00:00.000Z`) + tzOffsetMinutes * 60_000)
        : null;
      // remarcar na volta não conta como adiar
      await this.writer.update(task.id, { deadline }, { advised: true });
    }
    await this.freshStart.apply(
      userId,
      {
        archiveTaskIds,
        focusTaskIds,
        enableGentleLoop: false,
        milestoneType: 'comeback',
        tzOffsetMinutes,
      },
      now,
    );
    await this.ledger.setExtra(userId, { comeback: null });
    return becameAway ? this.withRestored(userId, comeback, 'away', now) : this.view(userId);
  }

  async dismiss(userId: string): Promise<AbsencesView> {
    await this.ledger.setExtra(userId, { comeback: null });
    return this.view(userId);
  }

  private async askAbout(userId: string, comeback: Comeback): Promise<void> {
    await this.ledger.setExtra(userId, { comeback });
  }

  private async periodOf(userId: string, id: string): Promise<AbsenceView> {
    const period = isValidObjectId(id) ? await this.calendar.find(userId, id) : null;
    if (!period) throw new NotFoundException(NOT_FOUND);
    return period;
  }

  private async openTasks(userId: string, ids: string[]): Promise<TaskRecord[]> {
    if (!ids.length) return [];
    const found = await this.tasks.find({ ids: [...new Set(ids)] });
    return found.filter((task) => !task.isConcluded && userIdOr(task.userId) === userId);
  }

  /** Refaz a vida e a sequência dos dias que já passaram e conta na lista do que o app mudou. */
  private async withRestored(
    userId: string,
    { from, to }: DaySpan,
    kind: AbsenceKind,
    now: Date,
  ): Promise<AbsencesView> {
    const settings = await this.character.settingsOf(userId);
    const restored: Restored = {
      hp: await this.hp.refund(userId, settings, { from, to }),
      streak: kind === 'away' ? await this.consistency.restoreStreak(userId, { from, to }) : null,
    };
    if (restored.hp || restored.streak) {
      const days = from === to ? `em ${shortDay(from)}` : `de ${shortDay(from)} a ${shortDay(to)}`;
      await this.changes.record(
        userId,
        {
          source: 'absence',
          key: `absence:${kind}:${from}:${to}`,
          title: `${kind === 'away' ? 'Ausência' : 'Sem abrir o app'} ${days}: ${restoredText(restored)}`,
          reason:
            kind === 'away'
              ? 'Dias de ausência não tiram vida nem quebram a sequência'
              : 'Dias sem abrir o app não tiram vida',
          version: RULE_VERSION,
          basis: { from, to, ...restored },
          data: {},
        },
        now,
      );
    }
    return { ...(await this.view(userId)), restored };
  }
}
