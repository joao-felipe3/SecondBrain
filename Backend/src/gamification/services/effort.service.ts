import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { RoutineService } from '../../routine/routine.service';
import { idText, type LoggedSession } from '../../shared/events';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { GameSettings } from '../game-settings.types';
import { gameStatus } from '../rules/character-snapshot.util';
import {
  EFFORT_PERIODS,
  EFFORT_TUNING,
  clampRpe,
  effortCost,
  effortFacts,
  estimateRpe,
  isHeavy,
  isLight,
  periodOfMinute,
  type EffortAnswer,
  type EffortFacts,
} from '../rules/effort.util';
import { localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { FOCUS_KINDS } from '../rules/sanity-pressure.util';
import { lightDayReason, type LightDayReason } from '../rules/day-energy.util';
import { clampSanity } from '../rules/sanity-rules.util';
import { EffortLog } from '../schemas/effort-log.schema';
import { CharacterService } from './character.service';
import { DayEnergyService } from './day-energy.service';
import { DurabilityService } from './durability.service';
import { EnergyReaderService, NEUTRAL_ENERGY_FALLBACK } from './energy-reader.service';
import { GameLedgerService } from './game-ledger.service';

const MINUTES_PER_POMODORO = 30;
const DUPLICATE_KEY = 11000;

export interface TaskEffort {
  /** Previsão para cada bloco de 6 h do dia (madrugada, manhã, tarde e noite). */
  rpe: number[];
  cost: number[];
}

export interface DayEffortView {
  /** `null` quando não há o que comparar: dia passado ou jogo pausado. */
  energy: { level: number; estimated: boolean } | null;
  routineCost: number;
  tasks: Record<string, TaskEffort>;
}

export interface LightDay {
  /**
   * `debt`: dívida de manutenção (Fase 9, item 27);
   * `recovery`: dia de recuperação deliberada do plano de ciclo (Fase 15B, item 22).
   */
  reason: LightDayReason | 'debt' | 'recovery';
  heavy: Set<string>;
  light: Set<string>;
}

const NO_EFFORT: DayEffortView = { energy: null, routineCost: 0, tasks: {} };

/** Esforço percebido (Fase 14): estima o custo das tarefas, gasta a Energia na conclusão e aprende com as respostas. */
@Injectable()
export class EffortService {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    private readonly energy: EnergyReaderService,
    private readonly dayEnergy: DayEnergyService,
    private readonly durability: DurabilityService,
    private readonly tasks: TaskRepository,
    private readonly routine: RoutineService,
    @InjectModel(EffortLog.name) private readonly logs: Model<EffortLog>,
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
  ) {}

  // ------------------------------------------------------------------------------------------- conclusão e resposta

  async onTaskCompleted(
    userId: string,
    task: Record<string, unknown>,
    completedAt: Date,
    now: Date = new Date(),
  ): Promise<void> {
    if (gameStatus(await this.character.settingsOf(userId)) !== 'active') return;
    const taskId = idText(task._id);
    const { day, period } = await this.clockOf(userId, completedAt);
    const key = { userId, taskId, type: 'done', day } as const;
    if (!(await this.logs.exists(key))) {
      const facts = effortFacts(task);
      const plannedMinutes = Math.max(1, Number(task.pomodorosPlanned) || 1) * MINUTES_PER_POMODORO;
      const worked = await this.workedOn(userId, taskId, day);
      const minutes = worked.tracked ? worked.minutes : plannedMinutes;
      const estimate = estimateRpe({ ...facts, minutes, period }, await this.answers(userId));
      try {
        await this.logs.create({
          ...key,
          ...facts,
          period,
          minutes,
          plannedMinutes,
          estimate,
          occurredAt: completedAt,
        });
      } catch (error) {
        if ((error as { code?: number })?.code !== DUPLICATE_KEY) throw error;
      }
    }
    await this.settle(userId, taskId, now);
  }

  /** Um foco que só chegou depois da conclusão entra na conta da tarefa. */
  async onFocusLogged(userId: string, session: LoggedSession, now: Date = new Date()): Promise<void> {
    if (session.taskId && (FOCUS_KINDS as readonly string[]).includes(session.kind)) {
      await this.settle(userId, session.taskId, now);
    }
  }

  /** Vale perguntar o RPE desta tarefa? `pending` quando a conclusão ainda não foi registrada. */
  async ask(userId: string, taskId: string, now: Date = new Date()) {
    const settings = await this.character.settingsOf(userId);
    const skip = { status: 'skip' } as const;
    if (gameStatus(settings) !== 'active' || settings.rpePromptEnabled === false) return skip;
    const { day } = await this.clockOf(userId, now);
    const log = await this.logs.findOne({ userId, taskId: String(taskId), type: 'done', day });
    if (!log) return { status: 'pending' } as const;
    if (log.taskKind !== 'quest' || log.rpe !== null) return skip;
    if (log.minutes < EFFORT_TUNING.minMinutesToAsk) return skip;
    if (!log.askedAt) {
      const asked = await this.logs.countDocuments({ userId, day, askedAt: { $ne: null } });
      if (asked >= EFFORT_TUNING.asksPerDay) return skip;
      await this.logs.updateOne({ _id: log._id }, { $set: { askedAt: now } });
    }
    return { status: 'ask', estimate: log.estimate, minutes: log.minutes } as const;
  }

  /** "O quanto isso drenou sua barra?": guarda a resposta e acerta a diferença na Energia de hoje. */
  async answer(userId: string, taskId: string, rpe: number, now: Date = new Date()) {
    const log = await this.logs.findOneAndUpdate(
      { userId, taskId: String(taskId), type: 'done' },
      { $set: { rpe: clampRpe(Math.round(rpe)) } },
      { sort: { occurredAt: -1 }, returnDocument: 'after' },
    );
    if (!log) throw new NotFoundException('Essa missão ainda não foi concluída.');
    await this.settle(userId, log.taskId, now);
    return this.character.snapshot(userId, {}, now);
  }

  /** "Mais leve" ou "mais pesada" ao lado da previsão: conta como uma resposta. */
  async nudge(
    userId: string,
    input: { taskId: string; direction: 'lighter' | 'heavier'; minutes: number; atMinute?: number },
    now: Date = new Date(),
  ): Promise<TaskEffort> {
    if (gameStatus(await this.character.settingsOf(userId)) !== 'active') {
      throw new BadRequestException('O jogo está pausado ou desligado.');
    }
    const task = await this.tasks.findById(input.taskId);
    if (!task) throw new NotFoundException('Missão não encontrada.');
    const clock = await this.clockOf(userId, now);
    const period = input.atMinute === undefined ? clock.period : periodOfMinute(input.atMinute);
    const facts = effortFacts(task as unknown as Record<string, unknown>);
    const answers = await this.answers(userId);
    const situation = { ...facts, minutes: input.minutes, period };
    const estimate = estimateRpe(situation, answers);
    const step = input.direction === 'heavier' ? EFFORT_TUNING.nudge : -EFFORT_TUNING.nudge;
    const answer = { ...situation, rpe: clampRpe(estimate + step) };
    await this.logs.create({
      ...answer,
      userId,
      taskId: input.taskId,
      type: 'nudge',
      day: clock.day,
      estimate,
      occurredAt: now,
    });
    return this.estimate(facts, input.minutes, [answer, ...answers]);
  }

  /** O esforço de cada conclusão, por `tarefa:dia` e, só pela tarefa, o mais recente. */
  async effortByDay(
    userId: string,
    taskIds: string[],
    from: string,
    to: string,
  ): Promise<Map<string, { rpe: number | null; estimate: number }>> {
    if (!taskIds.length) return new Map();
    const rows = await this.logs
      .find({
        userId: { $eq: userId },
        taskId: { $in: taskIds },
        type: 'done',
        day: { $gte: String(from), $lte: String(to) },
      })
      .select({ taskId: 1, day: 1, rpe: 1, estimate: 1 })
      .sort({ occurredAt: 1 })
      .lean();
    return new Map(
      rows.flatMap(({ taskId, day, rpe, estimate }) => [
        [`${taskId}:${day}`, { rpe, estimate }],
        [taskId, { rpe, estimate }],
      ]),
    );
  }

  /** Quando a tarefa foi concluída pela última vez, se o app registrou. */
  async doneAt(userId: string, taskId: string): Promise<Date | null> {
    const row = await this.logs
      .findOne({ userId: { $eq: userId }, taskId: { $eq: taskId }, type: 'done' })
      .sort({ occurredAt: -1 })
      .select('occurredAt')
      .lean();
    return row?.occurredAt ?? null;
  }

  // ------------------------------------------------------------------------------------------------------ previsão

  /** O custo previsto das tarefas do dia e a Energia que há para elas. */
  async day(
    userId: string,
    date: string,
    items: ReadonlyArray<{ id: string; minutes: number }>,
    now: Date = new Date(),
  ): Promise<DayEffortView> {
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return NO_EFFORT;
    return {
      ...(await this.budget(userId, date, settings, now)),
      tasks: await this.costs(userId, items),
    };
  }

  /** O mesmo antes de o dia começar: a Energia é a média das manhãs, porque a de agora ainda é a de ontem. */
  async forecast(
    userId: string,
    date: string,
    items: ReadonlyArray<{ id: string; minutes: number }>,
    now: Date = new Date(),
  ): Promise<DayEffortView> {
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return NO_EFFORT;
    return {
      ...(await this.expected(userId, date, settings, now)),
      tasks: await this.costs(userId, items),
    };
  }

  private async costs(
    userId: string,
    items: ReadonlyArray<{ id: string; minutes: number }>,
  ): Promise<Record<string, TaskEffort>> {
    const [answers, rows] = await Promise.all([
      this.answers(userId),
      items.length ? this.tasks.find({ ids: items.map((item) => item.id) }) : [],
    ]);
    const byId = new Map(
      (rows as unknown as Array<Record<string, unknown>>).map((row) => [idText(row._id), row]),
    );
    const tasks = new Map<string, TaskEffort>();
    for (const { id, minutes } of items) {
      const row = byId.get(id);
      if (row) tasks.set(id, this.estimate(effortFacts(row), minutes, answers));
    }
    return Object.fromEntries(tasks);
  }

  private async expected(userId: string, date: string, settings: GameSettings, now: Date) {
    const { average } = await this.dayEnergy.view(userId, settings, now);
    return {
      energy: { level: average ?? NEUTRAL_ENERGY_FALLBACK, estimated: true },
      routineCost: await this.routine.energyCostOn(userId, date),
    };
  }

  private async budget(userId: string, date: string, settings: GameSettings, now: Date) {
    const { day: today, tz } = await this.clockOf(userId, now);
    if (date < today) return { energy: null, routineCost: 0 };
    if (date > today) return this.expected(userId, date, settings, now);
    const reading = await this.energy.read(userId, now);
    // a rotina que terminou antes da leitura já está dentro dela
    const readAt = reading.updatedAt ? new Date(reading.updatedAt) : null;
    const after = readAt && localDayKey(readAt, tz) === today ? minuteOf(readAt, tz) : 0;
    return {
      energy: { level: reading.level, estimated: reading.fallback },
      routineCost: await this.routine.energyCostOn(userId, date, after),
    };
  }

  /**
   * Num dia que pede leveza, separa as tarefas pesadas das leves; `null` num dia comum.
   * Vitais e dívida valem só para hoje; um dia de recuperação deliberada vale para qualquer dia marcado.
   */
  async lightDay(
    userId: string,
    date: string,
    settings: GameSettings,
    items: ReadonlyArray<{ id: string; facts: EffortFacts; minutes: number }>,
    now: Date = new Date(),
    options?: { recoveryDay?: boolean },
  ): Promise<LightDay | null> {
    let reason: LightDay['reason'] | null = null;
    let period = 1;
    if (gameStatus(settings) === 'active') {
      const state = await this.ledger.getState(userId);
      const tz = normalizeTzOffset(state.tzOffsetMinutes);
      if (localDayKey(now, tz) === date) {
        period = periodOfMinute(minuteOf(now, tz));
        const view = await this.dayEnergy.view(userId, settings, now, state);
        const inDebt = async () =>
          settings.durabilityEnabled === true &&
          (await this.durability.state(userId, settings, now, state)).holdsHeavy;
        reason =
          lightDayReason(view, clampSanity(state.extra?.sanity)) ?? ((await inDebt()) ? 'debt' : null);
      }
    }
    if (!reason && options?.recoveryDay) reason = 'recovery';
    if (!reason) return null;
    const answers = await this.answers(userId);
    const heavy = new Set<string>();
    const light = new Set<string>();
    for (const { id, facts, minutes } of items) {
      const rpe = estimateRpe({ ...facts, minutes, period }, answers);
      if (isHeavy(facts, rpe)) heavy.add(id);
      else if (isLight(facts, rpe)) light.add(id);
    }
    return { reason, heavy, light };
  }

  private estimate(facts: EffortFacts, minutes: number, answers: readonly EffortAnswer[]): TaskEffort {
    const rpe = EFFORT_PERIODS.map((period) => estimateRpe({ ...facts, minutes, period }, answers));
    return { rpe, cost: rpe.map((value) => effortCost(minutes, value)) };
  }

  // -------------------------------------------------------------------------------------------------------- conta

  /**
   * Refaz a conta da tarefa concluída hoje e mexe na Energia só pela diferença: concluir, responder ou receber um foco
   * atrasado passam todos por aqui. Um por vez, porque cada conta parte da anterior.
   */
  private settle(userId: string, taskId: string, now: Date): Promise<void> {
    return this.ledger.enqueue(userId, async () => {
      if (gameStatus(await this.character.settingsOf(userId)) !== 'active') return;
      const { day } = await this.clockOf(userId, now);
      const log = await this.logs.findOne({ userId, taskId, type: 'done', day });
      if (!log) return;
      const reading = await this.energy.read(userId, now);
      const readAt = reading.updatedAt ? new Date(reading.updatedAt) : new Date(0);
      const { tracked, minutes, minutesAfter } = await this.workedOn(userId, taskId, day, readAt);
      // sem foco registrado, só a resposta da pessoa gasta: não dá para saber quanto foi trabalhado
      const untracked = log.rpe !== null && log.occurredAt > readAt ? log.plannedMinutes : 0;
      const cost = effortCost(tracked ? minutesAfter : untracked, log.rpe ?? log.estimate);
      // o que saiu antes da última leitura já foi substituído por ela
      const charged = log.chargedAt && log.chargedAt > readAt ? log.cost : 0;
      if (cost !== charged) {
        await this.energy.spend(userId, cost - charged, log.rpe === null ? 'effort' : 'rpe', now);
      }
      await this.logs.updateOne(
        { _id: log._id },
        { $set: { cost, chargedAt: now, minutes: tracked ? minutes : log.plannedMinutes } },
      );
    });
  }

  /** Foco da tarefa no dia, e a parte que veio depois de `after`. `tracked`: já houve foco nela em algum dia? */
  private async workedOn(userId: string, taskId: string, day: string, after: Date = new Date(0)) {
    const tz = await this.character.tzOf(userId);
    const rows = await this.sessions
      .find({ userId: String(userId), taskId: String(taskId), kind: { $in: [...FOCUS_KINDS] } })
      .select({ startedAt: 1, endedAt: 1, actualSeconds: 1 })
      .lean();
    // a fila de reenvio pode ter gravado a mesma sessão duas vezes
    const unique = [...new Map(rows.map((s) => [s.startedAt.getTime(), s])).values()];
    const today = unique.filter((s) => localDayKey(s.endedAt, tz) === day);
    const sum = (list: typeof unique) =>
      Math.round(list.reduce((total, s) => total + s.actualSeconds, 0) / 60);
    return {
      tracked: unique.length > 0,
      minutes: sum(today),
      minutesAfter: sum(today.filter((s) => s.endedAt > after)),
    };
  }

  private async answers(userId: string): Promise<EffortAnswer[]> {
    const rows = await this.logs
      .find({ userId, rpe: { $ne: null } })
      .sort({ occurredAt: -1 })
      .limit(EFFORT_TUNING.historySize)
      .lean();
    return rows as unknown as EffortAnswer[];
  }

  private async clockOf(userId: string, at: Date) {
    const state = await this.ledger.getState(userId);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    return { tz, day: localDayKey(at, tz), period: periodOfMinute(minuteOf(at, tz)) };
  }
}

/** Minutos desde a meia-noite local. */
function minuteOf(at: Date, tz: number): number {
  const local = new Date(at.getTime() - tz * 60_000);
  return local.getUTCHours() * 60 + local.getUTCMinutes();
}
