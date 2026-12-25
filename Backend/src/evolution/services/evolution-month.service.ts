import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { uniqueByStart } from '../rules/evolution.util';
import { defaultMonth, monthOf, monthSpans, type MonthSpan } from '../rules/month.util';

export interface MonthTotals {
  minutes: number;
  /** Missões concluídas. */
  tasks: number;
  /** Cuidados da rotina cumpridos: contados à parte para um hábito diário não esconder o resto. */
  routine: number;
}

export interface MonthProject {
  id: string | null;
  name: string | null;
  minutes: number;
  /** Minutos no mês anterior, no mesmo trecho. `null`: sem histórico para comparar. */
  minutesBefore: number | null;
  /** As missões concluídas, na ordem em que foram feitas. */
  done: string[];
}

export interface EvolutionMonthView extends MonthSpan {
  /** O mês ainda não acabou. */
  running: boolean;
  /** O primeiro mês com algum registro: antes dele não há o que abrir. `null`: nada registrado. */
  firstMonth: string | null;
  thisMonth: string;
  now: MonthTotals;
  before: (MonthSpan & MonthTotals) | null;
  projects: MonthProject[];
}

interface SessionRow {
  taskId?: string | null;
  startedAt: Date;
  actualSeconds: number;
}

interface ProjectShare {
  seconds: number;
  done: string[];
}

/** Resumo do mês: o que foi concluído, horas por projeto e o mês anterior ao lado. Sem nota nem cobrança. */
@Injectable()
export class EvolutionMonthService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly character: CharacterService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
  ) {}

  async view(userId: string, asked?: string, now: Date = new Date()): Promise<EvolutionMonthView> {
    const tz = await this.character.tzOf(userId);
    const today = localDayKey(now, tz);
    const thisMonth = monthOf(today);
    // um mês que ainda não chegou não tem resumo
    const month = asked && asked <= thisMonth ? asked : defaultMonth(today);
    const spans = monthSpans(month, today);
    const firstDay = await this.firstDay(userId, tz, now);

    const current = await this.read(userId, spans.now, tz);
    const comparable = firstDay !== null && firstDay <= spans.before.from;
    const previous = comparable ? await this.read(userId, spans.before, tz) : null;

    const ids = [...current.byProject.keys()].flatMap((id) => id ?? []);
    const names = new Map(
      (ids.length ? await this.projects.find({ ids }) : []).map((p) => [p.id, p.name]),
    );
    // um projeto apagado conta como "sem projeto", e os que ficaram sem nome se juntam
    const merged = new Map<string | null, ProjectShare & { before: number }>();
    for (const [id, { seconds, done }] of current.byProject) {
      const key = names.has(id ?? '') ? id : null;
      const row = merged.get(key) ?? { seconds: 0, done: [], before: 0 };
      row.seconds += seconds;
      row.done.push(...done);
      row.before += previous?.byProject.get(id)?.seconds ?? 0;
      merged.set(key, row);
    }

    return {
      ...spans.now,
      running: month === thisMonth,
      firstMonth: firstDay && monthOf(firstDay),
      thisMonth,
      now: current.totals,
      before: previous && { ...spans.before, ...previous.totals },
      projects: [...merged]
        .map(([id, row]) => ({
          id,
          name: names.get(id ?? '') ?? null,
          minutes: Math.round(row.seconds / 60),
          minutesBefore: previous && Math.round(row.before / 60),
          done: row.done,
        }))
        .filter(({ minutes, done }) => minutes > 0 || done.length > 0)
        .sort((a, b) => b.minutes - a.minutes || b.done.length - a.done.length),
    };
  }

  private work(userId: string) {
    return {
      userId: { $eq: userId },
      kind: { $in: [...JOURNAL_KINDS] },
      actualSeconds: { $gt: 0 },
    };
  }

  /** O primeiro dia com tempo registrado ou tarefa concluída. */
  private async firstDay(userId: string, tz: number, now: Date): Promise<string | null> {
    const [session, finished] = await Promise.all([
      this.sessions
        .findOne(this.work(userId))
        .sort({ startedAt: 1 })
        .select({ startedAt: 1 })
        .lean<Pick<SessionRow, 'startedAt'>>(),
      this.tasks.find({ finishedBetween: { from: new Date(0), to: now } }),
    ]);
    const instants = [session?.startedAt, ...finished.map((task) => task.statusUpdatedAt)]
      .filter((at): at is Date => Boolean(at))
      .map((at) => new Date(at).getTime());
    if (!instants.length) return null;
    return localDayKey(new Date(instants.reduce((a, b) => Math.min(a, b))), tz);
  }

  private async read(userId: string, { from, to }: MonthSpan, tz: number) {
    const { start, end } = dayBounds(from, to, tz);
    const [found, finished] = await Promise.all([
      this.sessions
        .find({ ...this.work(userId), startedAt: { $gte: start, $lt: end } })
        .select({ taskId: 1, startedAt: 1, actualSeconds: 1 })
        .lean<SessionRow[]>(),
      this.tasks.find({ finishedBetween: { from: start, to: end } }),
    ]);
    const rows = uniqueByStart(found);
    const worked = [...new Set(rows.flatMap((row) => row.taskId ?? []))];
    const owners = worked.length ? await this.tasks.find({ ids: worked }) : [];
    const projectOf = new Map(owners.map((task) => [task.id, task.project ?? null]));

    const byProject = new Map<string | null, ProjectShare>();
    const share = (id: string | null) => {
      const row = byProject.get(id) ?? { seconds: 0, done: [] };
      byProject.set(id, row);
      return row;
    };
    let seconds = 0;
    for (const row of rows) {
      seconds += row.actualSeconds;
      share(projectOf.get(row.taskId ?? '') ?? null).seconds += row.actualSeconds;
    }
    const quests = finished
      .filter((task) => task.kind !== 'upkeep')
      .sort((a, b) => Number(a.statusUpdatedAt ?? 0) - Number(b.statusUpdatedAt ?? 0));
    for (const task of quests) share(task.project ?? null).done.push(task.name);
    const totals: MonthTotals = {
      minutes: Math.round(seconds / 60),
      tasks: quests.length,
      routine: finished.length - quests.length,
    };
    return { totals, byProject };
  }
}
