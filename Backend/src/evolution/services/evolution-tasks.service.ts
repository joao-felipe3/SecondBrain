import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, diffDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import type { Bottleneck, Way } from '../../mirror/rules/debrief.util';
import { Debrief } from '../../mirror/schemas/debrief.schema';
import { StartHelp } from '../../mirror/schemas/start-help.schema';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { SETTINGS_DEFAULTS } from '../../settings/settings.defaults';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { fullWeeksSince, mondayOf, uniqueByStart, type EvolutionPeriod } from '../rules/evolution.util';
import {
  TASKS_NEEDS,
  plannedMinutesOf,
  rankedAnswers,
  totalsOf,
  type DebriefAnswer,
  type EstimateTotals,
  type TaskEstimate,
} from '../rules/tasks.util';

export interface EstimateWeek extends EstimateTotals {
  from: string;
  to: string;
}

export interface EvolutionTasksView {
  period: EvolutionPeriod;
  until: string;
  /** O mínimo de cada gráfico, para a tela dizer quanto falta. */
  needs: typeof TASKS_NEEDS;
  estimates: {
    /** Da mais antiga para a mais nova, pela semana em que a tarefa terminou. */
    weeks: EstimateWeek[];
    now: EstimateTotals;
    /** O período anterior, do mesmo tamanho. `null`: o histórico não cobre tudo e a comparação enganaria. */
    before: EstimateTotals | null;
  };
  /** Onde travou, da resposta mais comum para a menos. */
  stuck: Array<{ id: Bottleneck; count: number }>;
  /** O que a pessoa disse que funcionou, nas conversas e na ajuda para começar. O que ela só pretende tentar não entra. */
  helped: Array<{ id: Way; count: number }>;
}

interface SessionRow {
  taskId: string;
  startedAt: Date;
  actualSeconds: number;
}

/** Previsão contra o tempo registrado, e o que a pessoa contou nas conversas curtas. */
@Injectable()
export class EvolutionTasksService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    @InjectModel(Debrief.name) private readonly debriefs: Model<Debrief>,
    @InjectModel(StartHelp.name) private readonly startHelps: Model<StartHelp>,
    private readonly character: CharacterService,
    private readonly settings: SettingsService,
    private readonly tasks: TaskRepository,
  ) {}

  async view(
    userId: string,
    period: EvolutionPeriod,
    now: Date = new Date(),
  ): Promise<EvolutionTasksView> {
    const tz = await this.character.tzOf(userId);
    const thisMonday = mondayOf(localDayKey(now, tz));
    const until = addDays(thisMonday, -1);
    const from = addDays(thisMonday, -7 * period);
    const { start, end } = dayBounds(from, until, tz);
    const [estimates, answers, started] = await Promise.all([
      this.estimates(userId, period, thisMonday, tz),
      this.debriefs
        .find({
          userId: { $eq: userId },
          skipped: false,
          day: { $gte: from, $lte: until },
        })
        .select({ bottleneck: 1, worked: 1 })
        .lean<DebriefAnswer[]>(),
      this.startHelps
        .find({ userId: { $eq: userId }, helped: true, chosenAt: { $gte: start, $lt: end } })
        .select({ way: 1 })
        .lean(),
    ]);
    return {
      period,
      until,
      needs: TASKS_NEEDS,
      estimates,
      stuck: rankedAnswers(answers.map(({ bottleneck }) => bottleneck)),
      helped: rankedAnswers([...answers.map(({ worked }) => worked), ...started.map(({ way }) => way)]),
    };
  }

  private async estimates(
    userId: string,
    period: EvolutionPeriod,
    thisMonday: string,
    tz: number,
  ): Promise<EvolutionTasksView['estimates']> {
    const work = {
      userId: { $eq: userId },
      kind: { $in: [...JOURNAL_KINDS] },
      actualSeconds: { $gt: 0 },
    };
    const first = await this.sessions
      .findOne(work)
      .sort({ startedAt: 1 })
      .select({ startedAt: 1 })
      .lean();
    const recorded = fullWeeksSince(first ? localDayKey(first.startedAt, tz) : null, thisMonday);
    const shown = Math.min(recorded, period);
    const count = recorded >= period * 2 ? period * 2 : shown;
    if (!count) return { weeks: [], now: totalsOf([]), before: null };

    const oldest = addDays(thisMonday, -7 * count);
    const { start, end } = dayBounds(oldest, addDays(thisMonday, -1), tz);
    // a rotina se repete sem ser prevista de novo, e não diz nada sobre prever
    const finished = (await this.tasks.find({ finishedBetween: { from: start, to: end } })).filter(
      (task) => task.kind !== 'upkeep',
    );
    const ids = finished.map((task) => task.id);
    const [{ pomodoroFocusMin }, rows, oneOffs] = await Promise.all([
      this.settings.getSettings(userId),
      // o tempo da tarefa inteira, mesmo o de antes do período
      this.sessions
        .find({ ...work, taskId: { $in: ids } })
        .select({ taskId: 1, startedAt: 1, actualSeconds: 1 })
        .lean<SessionRow[]>(),
      // a pessoa disse que o desvio foi só daquela vez
      this.debriefs.distinct('taskId', {
        userId: { $eq: userId },
        taskId: { $in: ids },
        estimate: 'one-off',
      }),
    ]);
    const seconds = new Map<string, number>();
    for (const { taskId, actualSeconds } of uniqueByStart(rows)) {
      seconds.set(taskId, (seconds.get(taskId) ?? 0) + actualSeconds);
    }

    const weeks = Array.from({ length: count }, (): TaskEstimate[] => []);
    for (const task of finished) {
      const planned = plannedMinutesOf(task, pomodoroFocusMin || SETTINGS_DEFAULTS.pomodoroFocusMin);
      const actual = (seconds.get(task.id) ?? 0) / 60;
      if (!planned || !actual || !task.statusUpdatedAt || oneOffs.includes(task.id)) continue;
      const week = Math.floor(diffDays(oldest, localDayKey(task.statusUpdatedAt, tz)) / 7);
      weeks[week].push({ planned, actual });
    }
    return {
      weeks: weeks.slice(-shown).map((tasks, i) => {
        const from = addDays(thisMonday, -7 * (shown - i));
        return { from, to: addDays(from, 6), ...totalsOf(tasks) };
      }),
      now: totalsOf(weeks.slice(-shown).flat()),
      before: count > shown ? totalsOf(weeks.slice(0, -shown).flat()) : null,
    };
  }
}
