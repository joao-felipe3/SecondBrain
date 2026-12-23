import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, diffDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { EffortService } from '../../gamification/services/effort.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { LOAD_TUNING, loadNumbers, sessionLoad, type LoadNumbers } from '../rules/load.util';

/** Bem além da carga de base: o que aconteceu antes disto quase não pesa mais. */
const HISTORY_DAYS = LOAD_TUNING.chronicDays * 3;

export interface LoadWeek {
  from: string;
  to: string;
  load: number;
  minutes: number;
}

export type LoadView =
  | { status: 'learning'; days: number; worked: number; needDays: number; needWorked: number }
  | ({
      status: 'ready';
      /** Da semana mais nova para a mais antiga; todas terminam em `to`. */
      weeks: LoadWeek[];
      /** Parte do tempo (0 a 1) com esforço respondido pela pessoa; o resto é estimado. */
      rated: number;
    } & LoadNumbers);

@Injectable()
export class LoadService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly effort: EffortService,
    private readonly character: CharacterService,
  ) {}

  /** A conta vai até ontem: o dia de hoje pela metade pareceria descanso. */
  async view(userId: string, now: Date = new Date()): Promise<LoadView> {
    const tz = await this.character.tzOf(userId);
    const last = addDays(localDayKey(now, tz), -1);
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
    const numbers = loadNumbers(load);
    if (!numbers) {
      return {
        status: 'learning',
        days: length,
        worked: load.filter((value) => value > 0).length,
        needDays: LOAD_TUNING.minHistoryDays,
        needWorked: LOAD_TUNING.minWorkedDays,
      };
    }
    return {
      status: 'ready',
      ...numbers,
      weeks: weeksOf(load, minutes, last),
      rated: Math.round((ratedMinutes / allMinutes) * 100) / 100,
    };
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
