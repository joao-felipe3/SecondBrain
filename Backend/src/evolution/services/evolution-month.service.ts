import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { JOURNAL_KINDS, dayBounds } from '../../journal/rules/journal.util';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { LifeAreasService, type LifeAreaView } from '../../life-areas/life-areas.service';
import type { ProjectRecord } from '../../projects/domain/project.types';
import { ProjectRepository } from '../../projects/repositories/project.repository';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { uniqueByStart } from '../rules/evolution.util';
import { defaultMonth, monthOf, monthSpans, type MonthSpan } from '../rules/month.util';

export interface MonthTotals {
  minutes: number;
  /** Tudo o que foi concluído, com a rotina: é nela que estão muitos hábitos. */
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

export interface MonthArea {
  id: string | null;
  name: string | null;
  minutes: number;
  minutesBefore: number | null;
  /** Missões concluídas. */
  tasks: number;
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
  /** O mesmo mês por área da vida. Vazio enquanto nada tem área. */
  areas: MonthArea[];
}

interface SessionRow {
  taskId?: string | null;
  startedAt: Date;
  actualSeconds: number;
}

interface AreaShare {
  seconds: number;
  tasks: number;
}

interface ProjectShare {
  seconds: number;
  done: string[];
}

/** A área do próprio hábito; sem ela, a do projeto. Uma área apagada não conta. */
function areaResolver(projects: ProjectRecord[], known: Set<string>) {
  const ofProject = new Map(projects.map((project) => [project.id, project.areaId]));
  return (task?: TaskRecord): string | null => {
    const id = task?.areaId ?? ofProject.get(task?.project ?? '');
    return id && known.has(id) ? id : null;
  };
}

/** Sem nenhuma área com movimento, não há o que mostrar: só o "sem área" repetiria o total. */
function monthAreas(
  areas: LifeAreaView[],
  now: Map<string | null, AreaShare>,
  before: Map<string | null, AreaShare> | null,
): MonthArea[] {
  const names = new Map<string | null, string>(areas.map(({ id, name }) => [id, name]));
  const rows = [...new Set([...now.keys(), ...(before?.keys() ?? [])])]
    .map((id) => ({
      id,
      name: names.get(id) ?? null,
      minutes: Math.round((now.get(id)?.seconds ?? 0) / 60),
      minutesBefore: before && Math.round((before.get(id)?.seconds ?? 0) / 60),
      tasks: now.get(id)?.tasks ?? 0,
    }))
    .filter(({ minutes, minutesBefore, tasks }) => minutes || minutesBefore || tasks);
  if (!rows.some(({ id }) => id)) return [];
  // "sem área" fica no fim: não é uma área
  return rows.sort(
    (a, b) =>
      Number(a.id === null) - Number(b.id === null) || b.minutes - a.minutes || b.tasks - a.tasks,
  );
}

/** Resumo do mês: o que foi concluído, horas por projeto e o mês anterior ao lado. Sem nota nem cobrança. */
@Injectable()
export class EvolutionMonthService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly character: CharacterService,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly areas: LifeAreasService,
  ) {}

  async view(userId: string, asked?: string, now: Date = new Date()): Promise<EvolutionMonthView> {
    const tz = await this.character.tzOf(userId);
    const today = localDayKey(now, tz);
    const thisMonth = monthOf(today);
    // um mês que ainda não chegou não tem resumo
    const month = asked && asked <= thisMonth ? asked : defaultMonth(today);
    const spans = monthSpans(month, today);
    const firstDay = await this.firstDay(userId, tz, now);

    const [projects, areas] = await Promise.all([this.projects.find(), this.areas.list(userId)]);
    const areaOf = areaResolver(projects, new Set(areas.map(({ id }) => id)));
    const current = await this.read(userId, spans.now, tz, areaOf);
    const comparable = firstDay !== null && firstDay <= spans.before.from;
    const previous = comparable ? await this.read(userId, spans.before, tz, areaOf) : null;

    const names = new Map(projects.map((p) => [p.id, p.name]));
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
      areas: monthAreas(areas, current.byArea, previous?.byArea ?? null),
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

  private async read(
    userId: string,
    { from, to }: MonthSpan,
    tz: number,
    areaOf: (task?: TaskRecord) => string | null,
  ) {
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
    const ownerOf = new Map(owners.map((task) => [task.id, task]));
    // a área é da série: escolhida hoje, vale também para as vezes que já passaram
    const series = [...new Set([...owners, ...finished].flatMap((t) => t.parentRecurringId ?? []))];
    const seriesOf = new Map(
      (series.length ? await this.tasks.find({ ids: series }) : []).map((task) => [task.id, task]),
    );

    const byProject = new Map<string | null, ProjectShare>();
    const share = (id: string | null) => {
      const row = byProject.get(id) ?? { seconds: 0, done: [] };
      byProject.set(id, row);
      return row;
    };
    const byArea = new Map<string | null, AreaShare>();
    const areaShare = (task?: TaskRecord) => {
      const id = areaOf(seriesOf.get(task?.parentRecurringId ?? '') ?? task);
      const row = byArea.get(id) ?? { seconds: 0, tasks: 0 };
      byArea.set(id, row);
      return row;
    };
    let seconds = 0;
    for (const row of rows) {
      const owner = ownerOf.get(row.taskId ?? '');
      seconds += row.actualSeconds;
      share(owner?.project ?? null).seconds += row.actualSeconds;
      areaShare(owner).seconds += row.actualSeconds;
    }
    const quests = finished
      .filter((task) => task.kind !== 'upkeep')
      .sort((a, b) => Number(a.statusUpdatedAt ?? 0) - Number(b.statusUpdatedAt ?? 0));
    for (const task of quests) share(task.project ?? null).done.push(task.name);
    for (const task of finished) areaShare(task).tasks += 1;
    const totals: MonthTotals = {
      minutes: Math.round(seconds / 60),
      tasks: quests.length,
      routine: finished.length - quests.length,
    };
    return { totals, byProject, byArea };
  }
}
