import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { uniqueByStart } from '../../evolution/rules/evolution.util';
import { addDays, diffDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import type { ProjectRecord } from '../../projects/domain/project.types';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import type { WorkType } from '../../shared/domain/work-type';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { isSeriesTemplate, seriesIdOf } from '../../tasks/services/workflow/utils/habit-series.utils';
import {
  CYCLE_TUNING,
  cycleDayOn,
  cycleNumbers,
  isRecoveryDay,
  lastDayOf,
  minutesIn,
  normalizeRecoveryWeekdays,
  normalizeWeekKinds,
  suggestedGoal,
  uniformWeekKinds,
  weekGoal,
  weekIndexOf,
  weekRange,
  weekdayOf,
  type CycleNumbers,
  type CyclePeriodSchedule,
  type CycleWeeks,
  type MakerSuggestedMinutes,
  type PlanRole,
  type WeekIntensity,
  type WorkRow,
} from '../rules/cycle-plan.util';
import { CyclePlan } from '../schemas/cycle-plan.schema';
import type { LightWeekPeriod } from '../rules/light-week.util';
import { LightWeekService } from './light-week.service';

/** Projetos fechados não recebem mais foco. */
const CLOSED = ['archived', 'completed'];

export interface PlanSide {
  projectId: string;
  /** `null`: o projeto foi apagado. */
  name: string | null;
  workType: WorkType | null;
  /** Meta escolhida, em minutos por semana. */
  goal: number;
  /** A desta semana, menor quando há semana leve. */
  weekGoal: number;
  /** A pessoa aceitou uma meta menor só para esta semana. */
  eased: boolean;
  /** Minutos feitos nesta semana. */
  minutes: number;
}

export interface CyclePlanView {
  from: string;
  to: string;
  weeks: CycleWeeks;
  /** A semana em curso, a partir de 1; terminado o plano, a última. */
  week: number;
  over: boolean;
  /** Intensidade planejada de cada semana do ciclo. */
  weekKinds: WeekIntensity[];
  /** Intensidade da semana atual (`light`, `medium` ou `heavy`). */
  currentIntensity: WeekIntensity;
  /** Duração sugerida de Bloco Maker (min) para o ritmo de hoje. */
  makerMinutes: MakerSuggestedMinutes;
  /** Quantos Blocos Maker foram feitos nos projetos do plano nesta semana. */
  makerBlocks: number;
  /** Dias fixos de recuperação deliberada na semana (0 = domingo … 6 = sábado). */
  recoveryWeekdays: number[];
  /** Hoje está marcado como dia de recuperação deliberada? */
  recoveryToday: boolean;
  main: PlanSide;
  support: PlanSide | null;
  habit: { id: string; name: string | null; done: number } | null;
  /** Minutos desta semana em tudo o que não é do plano. */
  others: number;
  current: CycleNumbers & { from: string; to: string };
  total: CycleNumbers;
  /** Minutos nos projetos do plano, semana a semana, até a atual. */
  history: Array<{ from: string; to: string; minutes: number; intensity: WeekIntensity }>;
}

export interface CyclePlanOptions {
  projects: Array<{
    id: string;
    name: string;
    workType: WorkType | null;
    /** Minutos por semana que a pessoa já faz nele; `null` sem registro. */
    usual: number | null;
    /** A meta que o próprio projeto já tem, em minutos por semana. */
    planned: number | null;
  }>;
  habits: Array<{ id: string; name: string }>;
  /** Dias de registro por trás das sugestões, até o máximo de `basisDays`. */
  recordedDays: number;
  basisDays: number;
}

export interface CyclePlanInput {
  weeks: CycleWeeks;
  mainId: string;
  mainGoal: number;
  supportId?: string | null;
  supportGoal?: number | null;
  habitId?: string | null;
  weekKinds?: WeekIntensity[];
  recoveryWeekdays?: number[];
}

/** O plano de algumas semanas: a pessoa escolhe, o app soma o que já foi feito. */
@Injectable()
export class CyclePlanService {
  constructor(
    @InjectModel(CyclePlan.name) private readonly plans: Model<CyclePlan>,
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly character: CharacterService,
    private readonly lightWeeks: LightWeekService,
  ) {}

  async view(userId: string, now: Date = new Date()): Promise<{ plan: CyclePlanView | null }> {
    const plan = await this.planOf(userId);
    if (!plan) return { plan: null };
    const tz = await this.character.tzOf(userId);
    const today = localDayKey(now, tz);
    const to = lastDayOf(plan.from, plan.weeks);
    const index = weekIndexOf(plan.from, plan.weeks, today) ?? plan.weeks - 1;
    const week = weekRange(plan.from, index);
    const ids = [plan.mainId, ...(plan.supportId ? [plan.supportId] : [])];
    const { start, end } = dayBounds(plan.from, week.to, tz);
    const [rows, projects, finished, light, habit] = await Promise.all([
      this.workBetween(userId, plan.from, week.to, tz),
      this.projects.find({ ids }),
      this.tasks.find({ projectIds: ids, finishedBetween: { from: start, to: end } }),
      this.lightWeeks.accepted(userId),
      plan.habitId ? this.habitWeek(plan.habitId, week, tz) : null,
    ]);
    const mine = rows.filter(({ projectId }) => projectId !== null && ids.includes(projectId));
    const inWeek = (range: { from: string; to: string }) => (row: { day: string }) =>
      row.day >= range.from && row.day <= range.to;
    const done = finished.flatMap(({ statusUpdatedAt }) =>
      statusUpdatedAt ? { day: localDayKey(statusUpdatedAt, tz) } : [],
    );
    const thisWeek = rows.filter(inWeek(week));
    const weekKinds = normalizeWeekKinds(plan.weeks, plan.weekKinds);
    const currentIntensity = weekKinds[index] ?? 'medium';
    const recoveryWeekdays = normalizeRecoveryWeekdays(plan.recoveryWeekdays);
    const schedule = scheduleFrom(plan, projects.find(({ id }) => id === plan.mainId)?.workType ?? null);
    const dayPeriod = cycleDayOn(schedule, today);
    const recoveryToday = dayPeriod ? dayPeriod.recoveryDay : isRecoveryDay(schedule, today);
    const makerMinutes = dayPeriod
      ? dayPeriod.makerMinutes
      : CYCLE_TUNING.makerMinutes[currentIntensity];
    const side = (role: PlanRole, projectId: string, goal: number): PlanSide => {
      const project = projects.find(({ id }) => id === projectId);
      return {
        projectId,
        name: project?.name ?? null,
        workType: project?.workType ?? null,
        goal,
        weekGoal: goalOf(plan, role, goal, week.from, light, currentIntensity),
        eased: easedGoal(plan, role, week.from) !== null,
        minutes: minutesIn(thisWeek, projectId),
      };
    };
    const mineThisWeek = mine.filter(inWeek(week));
    const current = cycleNumbers(mineThisWeek, done.filter(inWeek(week)).length);
    const makerBlocks = mineThisWeek.filter((row) => row.kind === 'maker').length;
    return {
      plan: {
        from: plan.from,
        to,
        weeks: plan.weeks,
        week: index + 1,
        over: today > to,
        weekKinds,
        currentIntensity,
        makerMinutes,
        makerBlocks,
        recoveryWeekdays,
        recoveryToday,
        main: side('main', plan.mainId, plan.mainGoal),
        support: plan.supportId
          ? side('support', plan.supportId, plan.supportGoal ?? CYCLE_TUNING.minGoal)
          : null,
        habit,
        others: Math.max(0, cycleNumbers(thisWeek, 0).minutes - current.minutes),
        current: { ...week, ...current },
        total: cycleNumbers(mine, done.length),
        history: Array.from({ length: index + 1 }, (_, i) => {
          const range = weekRange(plan.from, i);
          return {
            ...range,
            minutes: cycleNumbers(mine.filter(inWeek(range)), 0).minutes,
            intensity: weekKinds[i] ?? 'medium',
          };
        }),
      },
    };
  }

  /** O que dá para escolher, com a meta que a pessoa já costuma fazer. */
  async options(userId: string, now: Date = new Date()): Promise<CyclePlanOptions> {
    const { basisDays } = CYCLE_TUNING;
    const tz = await this.character.tzOf(userId);
    const today = localDayKey(now, tz);
    const [projects, habits, rows, first] = await Promise.all([
      this.projects.find(),
      this.habits(),
      this.workBetween(userId, addDays(today, 1 - basisDays), today, tz),
      this.sessions.findOne(this.workOf(userId)).sort({ startedAt: 1 }).select({ startedAt: 1 }).lean(),
    ]);
    const recordedDays = first
      ? Math.min(basisDays, diffDays(localDayKey(first.startedAt, tz), today) + 1)
      : 0;
    return {
      projects: projects.filter(isOpenProject).map((project) => ({
        id: project.id,
        name: project.name,
        workType: project.workType ?? null,
        usual: suggestedGoal(minutesIn(rows, project.id), recordedDays),
        planned: Math.round((Number(project.smartObjective?.weeklyHours) || 0) * 60) || null,
      })),
      habits,
      recordedDays,
      basisDays,
    };
  }

  /** Trocar o principal, ou guardar depois do fim, começa um plano novo hoje. O resto muda no mesmo plano. */
  async save(
    userId: string,
    input: CyclePlanInput,
    now: Date = new Date(),
  ): Promise<{ plan: CyclePlanView | null }> {
    const ids = [input.mainId, ...(input.supportId ? [input.supportId] : [])];
    const found = (await this.projects.find({ ids })).filter(isOpenProject);
    const main = found.find(({ id }) => id === input.mainId);
    const support = found.find(({ id }) => id === input.supportId);
    if (!main || (input.supportId && !support)) {
      throw new BadRequestException('Escolha projetos que ainda estão abertos.');
    }
    if (
      support &&
      (support.id === main.id || !input.supportGoal || input.supportGoal >= input.mainGoal)
    ) {
      throw new BadRequestException('O apoio é outro projeto, com uma meta menor que a do principal.');
    }
    const habit = input.habitId
      ? (await this.habits()).find(({ id }) => id === input.habitId)
      : undefined;
    if (input.habitId && !habit) throw new BadRequestException('Esse hábito não está mais ativo.');

    assertPeriodInput(input);

    const [last, tz] = await Promise.all([this.planOf(userId), this.character.tzOf(userId)]);
    const today = localDayKey(now, tz);
    const goesOn = last?.mainId === main.id && today <= lastDayOf(last.from, last.weeks);
    const from = goesOn ? last.from : today;
    await this.plans.updateOne(
      { userId: { $eq: userId } },
      {
        $set: {
          from,
          weeks: input.weeks,
          ...periodFields(input, last, from, goesOn),
          mainId: main.id,
          mainGoal: input.mainGoal,
          supportId: support?.id ?? null,
          supportGoal: support ? input.supportGoal : null,
          habitId: habit?.id ?? null,
          // quem mexe nas metas acabou de dizer o que quer
          eased: null,
        },
      },
      { upsert: true },
    );
    return this.view(userId, now);
  }

  /** Marca ou desmarca um dia específico como dia de recuperação deliberada dentro do plano em curso. */
  async setRecoveryDay(
    userId: string,
    active: boolean,
    day?: string,
    now: Date = new Date(),
  ): Promise<{ plan: CyclePlanView | null }> {
    const [plan, tz] = await Promise.all([this.planOf(userId), this.character.tzOf(userId)]);
    const target = day ?? localDayKey(now, tz);
    if (!plan || weekIndexOf(plan.from, plan.weeks, target) === null) {
      throw new BadRequestException('Monte um plano ativo para marcar dias de recuperação.');
    }
    const to = lastDayOf(plan.from, plan.weeks);
    const inRange = (list?: readonly string[]) =>
      (list ?? []).filter((d) => d >= plan.from && d <= to && d !== target);
    const fixed = normalizeRecoveryWeekdays(plan.recoveryWeekdays).includes(weekdayOf(target));
    const recoveryDates = inRange(plan.recoveryDates);
    const skipRecoveryDates = inRange(plan.skipRecoveryDates);
    if (active && !fixed) recoveryDates.push(target);
    if (!active && fixed) skipRecoveryDates.push(target);
    await this.plans.updateOne(
      { userId: { $eq: userId } },
      {
        $set: {
          recoveryDates: [...new Set(recoveryDates)].sort(),
          skipRecoveryDates: [...new Set(skipRecoveryDates)].sort(),
        },
      },
    );
    return this.view(userId, now);
  }

  /** Desenho de periodização do plano em curso (para o Plano do dia e o ajuste da semana). */
  async scheduleOf(userId: string): Promise<CyclePeriodSchedule | null> {
    const plan = await this.planOf(userId);
    if (!plan) return null;
    const [project] = await this.projects.find({ ids: [plan.mainId] });
    return scheduleFrom(plan, project?.workType ?? null);
  }

  async stop(userId: string): Promise<{ plan: null }> {
    await this.plans.deleteOne({ userId: { $eq: userId } });
    return { plan: null };
  }

  /** Os projetos que sobem no Plano do dia. Com a meta da semana cumprida, o projeto deixa de subir. */
  async focusOn(userId: string, day: string, tz: number): Promise<Map<string, PlanRole>> {
    const focus = new Map<string, PlanRole>();
    const plan = await this.planOf(userId);
    const index = plan ? weekIndexOf(plan.from, plan.weeks, day) : null;
    if (!plan || index === null) return focus;
    const week = weekRange(plan.from, index);
    const intensity = normalizeWeekKinds(plan.weeks, plan.weekKinds)[index] ?? 'medium';
    const [rows, light] = await Promise.all([
      this.workBetween(userId, week.from, week.to, tz),
      this.lightWeeks.accepted(userId),
    ]);
    const open = (role: PlanRole, projectId: string, goal: number) =>
      minutesIn(rows, projectId) < goalOf(plan, role, goal, week.from, light, intensity);
    if (open('main', plan.mainId, plan.mainGoal)) focus.set(plan.mainId, 'main');
    if (plan.supportId && open('support', plan.supportId, plan.supportGoal ?? 0))
      focus.set(plan.supportId, 'support');
    return focus;
  }

  /** Os projetos do plano em curso, o principal primeiro. Vazio sem plano ou fora das semanas dele. */
  async projectsOf(
    userId: string,
    now: Date = new Date(),
  ): Promise<Array<{ projectId: string; role: PlanRole }>> {
    const plan = await this.planOf(userId);
    if (!plan) return [];
    const today = localDayKey(now, await this.character.tzOf(userId));
    if (weekIndexOf(plan.from, plan.weeks, today) === null) return [];
    return [
      { projectId: plan.mainId, role: 'main' },
      ...(plan.supportId ? [{ projectId: plan.supportId, role: 'support' as const }] : []),
    ];
  }

  /**
   * Muda a meta só da semana em curso (`null` volta à normal) e devolve a que valia antes, ou `undefined` se o plano não
   * é mais o mesmo.
   */
  async easeWeek(
    userId: string,
    role: PlanRole,
    projectId: string,
    goal: number | null,
    now: Date = new Date(),
  ): Promise<number | null | undefined> {
    const plan = await this.planOf(userId);
    const today = localDayKey(now, await this.character.tzOf(userId));
    const index = plan ? weekIndexOf(plan.from, plan.weeks, today) : null;
    if (!plan || index === null || plan[role === 'main' ? 'mainId' : 'supportId'] !== projectId) {
      return undefined;
    }
    const { from } = weekRange(plan.from, index);
    const eased = plan.eased?.from === from ? plan.eased : { from };
    await this.plans.updateOne(
      { userId: { $eq: userId } },
      { $set: { eased: { ...eased, [role]: goal } } },
    );
    return easedGoal(plan, role, from);
  }

  private planOf(userId: string) {
    return this.plans.findOne({ userId: { $eq: userId } }).lean();
  }

  private workOf(userId: string) {
    return {
      userId: { $eq: userId },
      kind: { $in: [...JOURNAL_KINDS] },
      actualSeconds: { $gt: 0 },
    };
  }

  private async workBetween(userId: string, from: string, to: string, tz: number): Promise<WorkRow[]> {
    const { start, end } = dayBounds(from, to, tz);
    const found = await this.sessions
      .find({ ...this.workOf(userId), startedAt: { $gte: start, $lt: end } })
      .select({ taskId: 1, startedAt: 1, actualSeconds: 1, quality: 1, kind: 1 })
      .lean();
    const rows = uniqueByStart(found);
    const ids = [...new Set(rows.flatMap(({ taskId }) => taskId ?? []))];
    const tasks = ids.length ? await this.tasks.find({ ids }) : [];
    const projectOf = new Map(tasks.map((task) => [task.id, task.project ?? null]));
    return rows.map(({ taskId, startedAt, actualSeconds, quality, kind }) => ({
      day: localDayKey(startedAt, tz),
      minutes: actualSeconds / 60,
      quality: quality ?? null,
      projectId: projectOf.get(taskId ?? '') ?? null,
      kind,
    }));
  }

  /** Uma linha por hábito em curso ou pausado. */
  private async habits(): Promise<Array<{ id: string; name: string }>> {
    const rows = await this.tasks.find({ habit: true, concluded: false });
    const series = new Map<string, TaskRecord>();
    for (const row of rows) {
      const id = seriesIdOf(row);
      if (!series.has(id) || isSeriesTemplate(row)) series.set(id, row);
    }
    return [...series]
      .filter(([, row]) => row.seriesStatus !== 'ended' && !row.shelf)
      .map(([id, { name }]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  private async habitWeek(id: string, week: { from: string; to: string }, tz: number) {
    const series = await this.tasks.find({ recurringSeriesOf: id });
    const done = series.filter(({ isConcluded, recurringState, statusUpdatedAt }) => {
      if (!isConcluded || recurringState === 'skipped' || !statusUpdatedAt) return false;
      const day = localDayKey(statusUpdatedAt, tz);
      return day >= week.from && day <= week.to;
    }).length;
    return { id, name: (series.find(isSeriesTemplate) ?? series.at(-1))?.name ?? null, done };
  }
}

type Eased = Pick<CyclePlan, 'eased'>;
const easedGoal = ({ eased }: Eased, role: PlanRole, from: string): number | null =>
  eased?.from === from ? (eased[role] ?? null) : null;

const scheduleFrom = (
  plan: Pick<
    CyclePlan,
    'from' | 'weeks' | 'weekKinds' | 'recoveryWeekdays' | 'recoveryDates' | 'skipRecoveryDates'
  >,
  workType: WorkType | null,
): CyclePeriodSchedule => ({
  from: plan.from,
  weeks: plan.weeks,
  weekKinds: normalizeWeekKinds(plan.weeks, plan.weekKinds),
  recoveryWeekdays: normalizeRecoveryWeekdays(plan.recoveryWeekdays),
  recoveryDates: plan.recoveryDates ?? [],
  skipRecoveryDates: plan.skipRecoveryDates ?? [],
  workType,
});

/** A meta que vale na semana: a menor entre a intensidade/semana leve e a que a pessoa aceitou baixar. */
const goalOf = (
  plan: Eased,
  role: PlanRole,
  goal: number,
  from: string,
  light: LightWeekPeriod | null,
  intensity: WeekIntensity = 'medium',
): number => Math.min(weekGoal(goal, from, light, intensity), easedGoal(plan, role, from) ?? Infinity);

const isOpenProject = ({ kind, status }: ProjectRecord): boolean =>
  kind !== 'routine' && !CLOSED.includes(status);

function assertPeriodInput(input: CyclePlanInput): void {
  if (input.weekKinds && input.weekKinds.length !== input.weeks) {
    throw new BadRequestException('Informe a intensidade de cada semana do plano.');
  }
  if (
    input.recoveryWeekdays &&
    new Set(input.recoveryWeekdays).size > CYCLE_TUNING.maxRecoveryWeekdays
  ) {
    throw new BadRequestException('Escolha até 3 dias fixos de recuperação por semana.');
  }
}

function periodFields(
  input: CyclePlanInput,
  last: Pick<CyclePlan, 'weekKinds' | 'recoveryWeekdays' | 'recoveryDates' | 'skipRecoveryDates'> | null,
  from: string,
  goesOn: boolean,
) {
  const to = lastDayOf(from, input.weeks);
  const inRange = (dates?: readonly string[]) => (dates ?? []).filter((day) => day >= from && day <= to);
  const weekKinds = input.weekKinds
    ? normalizeWeekKinds(input.weeks, input.weekKinds)
    : goesOn
      ? normalizeWeekKinds(input.weeks, last?.weekKinds)
      : uniformWeekKinds(input.weeks);
  const recoveryWeekdays =
    input.recoveryWeekdays !== undefined
      ? normalizeRecoveryWeekdays(input.recoveryWeekdays)
      : goesOn
        ? normalizeRecoveryWeekdays(last?.recoveryWeekdays)
        : [];
  return {
    weekKinds,
    recoveryWeekdays,
    recoveryDates: goesOn ? inRange(last?.recoveryDates) : [],
    skipRecoveryDates: goesOn ? inRange(last?.skipRecoveryDates) : [],
  };
}
