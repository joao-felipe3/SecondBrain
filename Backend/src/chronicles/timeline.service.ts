import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../gamification/rules/game-days.util';
import { CharacterService } from '../gamification/services/character.service';
import { dayBounds } from '../journal/rules/journal.util';
import { ProjectRepository } from '../projects/repositories/project.repository';
import { SettingsService } from '../settings/settings.service';
import type { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { ChronicleEntry } from './schemas/chronicle-entry.schema';
import { entryItem, entryQuery, type TimelineFilter, type TimelineItem } from './timeline.util';

export interface TimelinePage {
  /** Do mais novo para o mais antigo, sempre em dias inteiros. */
  timeline: TimelineItem[];
  /** De onde continuar (`before` da próxima página). `null`: não há nada mais antigo. */
  nextBefore: string | null;
}

/** Quantos registros de cada tipo decidem o tamanho da página (ela vai até o começo do dia em que eles acabam). */
export const TIMELINE_PAGE = 40;
const BEGINNING = new Date(0);

/** "O que aconteceu?": as tarefas concluídas e os registros do Salão de Crônicas numa linha do tempo só. */
@Injectable()
export class TimelineService {
  constructor(
    @InjectModel(ChronicleEntry.name) private readonly entries: Model<ChronicleEntry>,
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly settings: SettingsService,
    private readonly character: CharacterService,
  ) {}

  async page(
    userId: string,
    filter: TimelineFilter | null = null,
    before: Date | null = null,
    limit = TIMELINE_PAGE,
  ): Promise<TimelinePage> {
    const [settings, tz, projects] = await Promise.all([
      this.settings.getSettings(userId),
      this.character.tzOf(userId),
      this.projects.find({}),
    ]);
    const game = settings?.gamificationEnabled !== false;
    const names = new Map(projects.map((project) => [String(project.id), project.name]));
    const nameOf = (id?: string | null) => (id ? (names.get(id) ?? null) : null);

    let to = before ?? new Date(Date.now() + 1000);
    for (;;) {
      let found = await this.between(userId, filter, game, BEGINNING, to, limit);
      const more = Math.max(
        ...[found.tasks.map(finishedAt), found.entries.map(createdAt)].map((dates) =>
          dates.length === limit ? dates[limit - 1].getTime() : -1,
        ),
      );
      let from: Date | null = null;
      if (more >= 0) {
        // uma lista encheu: a página acaba no começo do dia em que ela parou, com as duas completas até ali
        const day = localDayKey(more, tz);
        from = dayBounds(day, day, tz).start;
        found = await this.between(userId, filter, game, from, to);
      }

      const timeline = [
        ...found.tasks.map((task) => taskItem(task, nameOf(task.project && String(task.project)))),
        ...(await this.withoutKnownTasks(found.entries)).map((entry) =>
          entryItem(entry, nameOf(entry.projectId), game),
        ),
      ].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));

      // só havia vitórias de tarefas que já aparecem noutro dia: segue para trás
      if (!timeline.length && from) to = from;
      else return { timeline, nextBefore: from?.toISOString() ?? null };
    }
  }

  private async between(
    userId: string,
    filter: TimelineFilter | null,
    game: boolean,
    from: Date,
    to: Date,
    limit?: number,
  ): Promise<{ tasks: TaskRecord[]; entries: ChronicleEntry[] }> {
    const [tasks, entries] = await Promise.all([
      filter && filter !== 'task'
        ? []
        : this.tasks.find(
            { finishedBetween: { from, to }, skipped: false },
            { sort: [['statusUpdatedAt', -1]], limit },
          ),
      this.entries
        .find({
          userId: String(userId),
          createdAt: { $gte: from, $lt: to },
          ...entryQuery(filter, game),
        })
        .sort({ createdAt: -1 })
        // no Mongo, limite 0 é sem limite
        .limit(limit ?? 0)
        .lean<ChronicleEntry[]>()
        .exec(),
    ]);
    return { tasks, entries };
  }

  /** Concluir uma tarefa grava também uma "Vitória": enquanto a tarefa existir, quem aparece é ela. */
  private async withoutKnownTasks(entries: ChronicleEntry[]): Promise<ChronicleEntry[]> {
    const ids = entries.flatMap((entry) => victoryTask(entry) ?? []);
    if (!ids.length) return entries;
    const known = new Set((await this.tasks.find({ ids })).map((task) => String(task.id)));
    return entries.filter((entry) => !known.has(victoryTask(entry) ?? ''));
  }
}

const finishedAt = (task: TaskRecord) => new Date(task.statusUpdatedAt ?? 0);
const createdAt = (entry: ChronicleEntry) => new Date(entry.createdAt ?? 0);

function victoryTask(entry: ChronicleEntry): string | null {
  const taskId = entry.metadata?.taskId;
  return entry.kind === 'victory' && typeof taskId === 'string' ? taskId : null;
}

const taskItem = (task: TaskRecord, project: string | null): TimelineItem => ({
  id: String(task.id),
  kind: 'task',
  title: task.name,
  body: null,
  project,
  ai: false,
  occurredAt: finishedAt(task).toISOString(),
});
