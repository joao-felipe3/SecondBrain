import { ConflictException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, diffDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { EffortService } from '../../gamification/services/effort.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { resolveWorkType, type WorkType } from '../../shared/domain/work-type';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { LightWeekChoice } from '../dto/mirror.dto';
import {
  LIGHT_WEEK_TUNING,
  inLightWeek,
  lightWeekReason,
  type LightWeekPeriod,
  type LightWeekReason,
} from '../rules/light-week.util';
import { LOAD_TUNING, loadNumbers, sessionLoad, type LoadNumbers } from '../rules/load.util';
import { LightWeekService } from './light-week.service';

/** Bem além da carga de base: o que aconteceu antes disto quase não pesa mais. */
const HISTORY_DAYS = LOAD_TUNING.chronicDays * 3;

export interface LoadWeek {
  from: string;
  to: string;
  load: number;
  minutes: number;
}

/** Tempo dos últimos 7 dias, do maior para o menor. `null`: sem tipo. */
export interface TypeMinutes {
  type: WorkType | null;
  minutes: number;
}

export interface LightWeekView {
  /** A semana aceita, em curso. */
  active: LightWeekPeriod | null;
  /** A sugestão, quando a carga pede e a pessoa ainda não escolheu. */
  offer: { reason: LightWeekReason; days: number; factor: number } | null;
}

export type LoadView = { byType: TypeMinutes[]; lightWeek: LightWeekView } & (
  | { status: 'learning'; days: number; worked: number; needDays: number; needWorked: number }
  | ({
      status: 'ready';
      /** Da semana mais nova para a mais antiga; todas terminam em `to`. */
      weeks: LoadWeek[];
      /** Parte do tempo (0 a 1) com esforço respondido pela pessoa; o resto é estimado. */
      rated: number;
    } & LoadNumbers)
);

@Injectable()
export class LoadService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly effort: EffortService,
    private readonly character: CharacterService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly lightWeeks: LightWeekService,
  ) {}

  /** Só se aceita ou recusa o que está sendo sugerido; repetir o toque não muda nada. */
  async chooseLightWeek(
    userId: string,
    choice: LightWeekChoice,
    now: Date = new Date(),
  ): Promise<LightWeekView> {
    const { lightWeek } = await this.view(userId, now);
    const today = localDayKey(now, await this.character.tzOf(userId));
    if (choice === 'end') await this.lightWeeks.end(userId);
    else if (lightWeek.offer) {
      await this.lightWeeks.choose(userId, today, choice === 'accept' ? 'accepted' : 'declined');
    } else if (choice === 'accept' && !lightWeek.active) {
      throw new ConflictException('A semana leve não está mais sendo sugerida.');
    }
    return { active: await this.activeWeek(userId, today), offer: null };
  }

  /** A conta vai até ontem: o dia de hoje pela metade pareceria descanso. */
  async view(userId: string, now: Date = new Date()): Promise<LoadView> {
    const tz = await this.character.tzOf(userId);
    const today = localDayKey(now, tz);
    const last = addDays(today, -1);
    const oldest = addDays(last, 1 - HISTORY_DAYS);
    const { start, end } = dayBounds(oldest, last, tz);
    const rows = await this.sessions
      .find({
        userId: { $eq: userId },
        kind: { $in: [...JOURNAL_KINDS] },
        actualSeconds: { $gt: 0 },
        startedAt: { $gte: start, $lt: end },
      })
      .select({ taskId: 1, startedAt: 1, actualSeconds: 1 })
      .sort({ startedAt: 1 })
      .lean();
    // a fila de reenvio pode ter gravado a mesma sessão duas vezes
    const unique = [...new Map(rows.map((row) => [row.startedAt.getTime(), row])).values()];
    const effort = await this.effort.effortByDay(
      userId,
      [...new Set(unique.flatMap((row) => row.taskId ?? []))],
      oldest,
      last,
    );
    const first = unique.length ? localDayKey(unique[0].startedAt, tz) : null;
    const length = first ? diffDays(first, last) + 1 : 0;
    const load = new Array<number>(length).fill(0);
    const minutes = new Array<number>(length).fill(0);
    let [ratedMinutes, allMinutes] = [0, 0];
    for (const { taskId, startedAt, actualSeconds } of unique) {
      const day = localDayKey(startedAt, tz);
      const index = diffDays(first!, day);
      const worked = actualSeconds / 60;
      // o esforço daquele dia ou, se a tarefa terminou depois, o da conclusão dela
      const known = taskId ? (effort.get(`${taskId}:${day}`) ?? effort.get(taskId)) : undefined;
      load[index] += sessionLoad(worked, known?.rpe ?? known?.estimate ?? LOAD_TUNING.defaultRpe);
      minutes[index] += worked;
      allMinutes += worked;
      if (known?.rpe) ratedMinutes += worked;
    }
    const { start: weekStart } = dayBounds(addDays(last, -6), last, tz);
    const byType = await this.byType(unique.filter((row) => row.startedAt >= weekStart));
    const lightWeek = await this.lightWeek(userId, today, load);
    const numbers = loadNumbers(load);
    if (!numbers) {
      return {
        status: 'learning',
        byType,
        lightWeek,
        days: length,
        worked: load.filter((value) => value > 0).length,
        needDays: LOAD_TUNING.minHistoryDays,
        needWorked: LOAD_TUNING.minWorkedDays,
      };
    }
    return {
      status: 'ready',
      byType,
      lightWeek,
      ...numbers,
      weeks: weeksOf(load, minutes, last),
      rated: Math.round((ratedMinutes / allMinutes) * 100) / 100,
    };
  }

  private async lightWeek(
    userId: string,
    today: string,
    daily: readonly number[],
  ): Promise<LightWeekView> {
    const answered = await this.lightWeeks.answered(userId, today);
    const reason = answered ? null : lightWeekReason(daily);
    const { days, factor } = LIGHT_WEEK_TUNING;
    return {
      active: await this.activeWeek(userId, today),
      offer: reason && { reason, days, factor },
    };
  }

  private async activeWeek(userId: string, today: string): Promise<LightWeekPeriod | null> {
    const week = await this.lightWeeks.accepted(userId);
    return inLightWeek(week, today) ? week : null;
  }

  /** Uma tarefa apagada, ou uma sessão sem tarefa, conta como "sem tipo". */
  private async byType(
    rows: ReadonlyArray<{ taskId?: string | null; actualSeconds: number }>,
  ): Promise<TypeMinutes[]> {
    const ids = [...new Set(rows.flatMap((row) => row.taskId ?? []))];
    const tasks = ids.length ? await this.tasks.find({ ids }) : [];
    const projectIds = [...new Set(tasks.flatMap((task) => task.project ?? []))];
    const projects = projectIds.length ? await this.projects.find({ ids: projectIds }) : [];
    const taskById = new Map(tasks.map((task) => [task.id, task]));
    const projectById = new Map(projects.map((project) => [project.id, project]));
    const seconds = new Map<WorkType | null, number>();
    for (const { taskId, actualSeconds } of rows) {
      const task = taskById.get(taskId ?? '');
      const type = resolveWorkType(task, projectById.get(task?.project ?? ''));
      seconds.set(type, (seconds.get(type) ?? 0) + actualSeconds);
    }
    return [...seconds]
      .sort(([, a], [, b]) => b - a)
      .map(([type, total]) => ({ type, minutes: Math.round(total / 60) }));
  }
}

function weeksOf(load: readonly number[], minutes: readonly number[], last: string): LoadWeek[] {
  const sum = (list: readonly number[], end: number) =>
    Math.round(list.slice(Math.max(0, end - 7), end).reduce((total, value) => total + value, 0));
  // só semanas inteiras: uma semana cortada pareceria leve
  const count = Math.min(LOAD_TUNING.weeks, Math.floor(load.length / 7));
  return Array.from({ length: count }, (_, i) => {
    const end = load.length - i * 7;
    const to = addDays(last, -i * 7);
    return { from: addDays(to, -6), to, load: sum(load, end), minutes: sum(minutes, end) };
  });
}
