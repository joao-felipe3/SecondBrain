import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, diffDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { resolveWorkType, type WorkType } from '../../shared/domain/work-type';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import {
  USUAL_TUNING,
  firstFullWeek,
  mondayOf,
  usualMinutes,
  type EvolutionPeriod,
} from '../rules/evolution.util';

export interface EvolutionWeek {
  from: string;
  to: string;
  /** Minutos em missões; o foco sem tarefa entra aqui. */
  quest: number;
  /** Minutos em cuidados da rotina. */
  upkeep: number;
}

export interface EvolutionTotals {
  minutes: number;
  tasks: number;
  /** Dias com trabalho por semana, em média, com uma casa. */
  activeDays: number;
}

export interface EvolutionTimeView {
  period: EvolutionPeriod;
  /** Da mais antiga para a mais nova. Menos que `period` quando ainda não há histórico para tudo. */
  weeks: EvolutionWeek[];
  /** O último domingo: a semana em curso fica de fora. */
  until: string;
  /** Minutos da semana típica da pessoa. `null`: ainda não dá para saber. */
  usual: number | null;
  now: EvolutionTotals;
  /** O período anterior, do mesmo tamanho. `null`: o histórico não cobre tudo e a comparação enganaria. */
  before: EvolutionTotals | null;
  byProject: Array<{ id: string | null; name: string | null; minutes: number }>;
  byType: Array<{ type: WorkType | null; minutes: number }>;
}

interface SessionRow {
  taskId?: string | null;
  startedAt: Date;
  actualSeconds: number;
}

const minutesOf = (seconds: number): number => Math.round(seconds / 60);

/** Tempo por semana, comparado com o próprio passado da pessoa. */
@Injectable()
export class EvolutionTimeService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly character: CharacterService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
  ) {}

  async view(
    userId: string,
    period: EvolutionPeriod,
    now: Date = new Date(),
  ): Promise<EvolutionTimeView> {
    const tz = await this.character.tzOf(userId);
    const thisMonday = mondayOf(localDayKey(now, tz));
    const until = addDays(thisMonday, -1);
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
    const recorded = first
      ? Math.max(0, diffDays(firstFullWeek(localDayKey(first.startedAt, tz)), thisMonday) / 7)
      : 0;
    const count = Math.min(recorded, Math.max(period * 2, USUAL_TUNING.window));
    const shown = Math.min(recorded, period);
    const empty: EvolutionTotals = { minutes: 0, tasks: 0, activeDays: 0 };
    if (!count) {
      return {
        period,
        weeks: [],
        until,
        usual: null,
        now: empty,
        before: null,
        byProject: [],
        byType: [],
      };
    }

    const oldest = addDays(thisMonday, -7 * count);
    const { start, end } = dayBounds(oldest, until, tz);
    const [found, finished] = await Promise.all([
      this.sessions
        .find({ ...work, startedAt: { $gte: start, $lt: end } })
        .select({ taskId: 1, startedAt: 1, actualSeconds: 1 })
        .lean<SessionRow[]>(),
      this.tasks.find({ finishedBetween: { from: start, to: end } }),
    ]);
    // a fila de reenvio pode ter gravado a mesma sessão duas vezes
    const rows = [...new Map(found.map((row) => [row.startedAt.getTime(), row])).values()];
    const known = await this.tasksOf(rows);

    const weekOf = (instant: Date) => Math.floor(diffDays(oldest, localDayKey(instant, tz)) / 7);
    const seconds = Array.from({ length: count }, () => ({ quest: 0, upkeep: 0 }));
    const activeDays = Array.from({ length: count }, () => new Set<string>());
    const done = new Array<number>(count).fill(0);
    for (const row of rows) {
      const week = weekOf(row.startedAt);
      const kind = known.task(row.taskId)?.kind === 'upkeep' ? 'upkeep' : 'quest';
      seconds[week][kind] += row.actualSeconds;
      activeDays[week].add(localDayKey(row.startedAt, tz));
    }
    for (const task of finished) {
      if (task.statusUpdatedAt) done[weekOf(task.statusUpdatedAt)] += 1;
    }

    const weeks = seconds.map(({ quest, upkeep }, i): EvolutionWeek => {
      const from = addDays(oldest, i * 7);
      return { from, to: addDays(from, 6), quest: minutesOf(quest), upkeep: minutesOf(upkeep) };
    });
    const totals = (from: number, to: number): EvolutionTotals => ({
      minutes: weeks.slice(from, to).reduce((sum, week) => sum + week.quest + week.upkeep, 0),
      tasks: done.slice(from, to).reduce((sum, n) => sum + n, 0),
      activeDays:
        Math.round(
          (activeDays.slice(from, to).reduce((sum, days) => sum + days.size, 0) / (to - from)) * 10,
        ) / 10,
    });
    const inPeriod = rows.filter((row) => weekOf(row.startedAt) >= count - shown);
    return {
      period,
      weeks: weeks.slice(-shown),
      until,
      usual: usualMinutes(weeks.map((week) => week.quest + week.upkeep)),
      now: totals(count - shown, count),
      before: recorded >= period * 2 ? totals(count - period * 2, count - period) : null,
      ...known.split(inPeriod),
    };
  }

  /** As tarefas das sessões. Uma tarefa apagada, ou uma sessão sem tarefa, conta como "sem projeto" e "sem tipo". */
  private async tasksOf(rows: readonly SessionRow[]) {
    const ids = [...new Set(rows.flatMap((row) => row.taskId ?? []))];
    const tasks = ids.length ? await this.tasks.find({ ids }) : [];
    const projectIds = [...new Set(tasks.flatMap((task) => task.project ?? []))];
    const projects = projectIds.length ? await this.projects.find({ ids: projectIds }) : [];
    const taskById = new Map(tasks.map((task) => [task.id, task]));
    const projectById = new Map(projects.map((project) => [project.id, project]));
    const task = (id: string | null | undefined) => taskById.get(id ?? '');
    return {
      task,
      split: (list: readonly SessionRow[]): Pick<EvolutionTimeView, 'byProject' | 'byType'> => {
        const byProject = new Map<string | null, number>();
        const byType = new Map<WorkType | null, number>();
        for (const row of list) {
          const owner = task(row.taskId);
          const project = projectById.get(owner?.project ?? '');
          const type = resolveWorkType(owner, project);
          byProject.set(
            project?.id ?? null,
            (byProject.get(project?.id ?? null) ?? 0) + row.actualSeconds,
          );
          byType.set(type, (byType.get(type) ?? 0) + row.actualSeconds);
        }
        const ranked = <K>(map: Map<K, number>) => [...map].sort(([, a], [, b]) => b - a);
        return {
          byProject: ranked(byProject).map(([id, total]) => ({
            id,
            name: projectById.get(id ?? '')?.name ?? null,
            minutes: minutesOf(total),
          })),
          byType: ranked(byType).map(([type, total]) => ({ type, minutes: minutesOf(total) })),
        };
      },
    };
  }
}
