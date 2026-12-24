import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectRepository } from '../../../projects/repositories/project.repository';
import { DomainEventBus, DomainEvents, TaskUpdatedEvent } from '../../../shared/events';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository, TrashedTask } from '../../repositories/task.repository';
import { TRASH_DAYS } from '../../schemas/task-trash.schema';
import { TaskImpactService } from '../dependencies/task-impact.service';
import { isSeriesTemplate } from './utils/habit-series.utils';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ArchiveItem {
  id: string;
  name: string;
  kind: 'quest' | 'upkeep';
  projectId: string | null;
}

export interface TaskArchiveView {
  /** `since`: dia (AAAA-MM-DD) em que foi arquivada. */
  archived: Array<ArchiveItem & { since: string | null }>;
  /** `daysLeft`: dias até sumir de vez. */
  trashed: Array<ArchiveItem & { deletedAt: Date; daysLeft: number }>;
}

const toItem = (task: TaskRecord): ArchiveItem => ({
  id: task.id,
  name: task.name,
  kind: task.kind === 'upkeep' ? 'upkeep' : 'quest',
  projectId: task.project ?? null,
});

/** O que saiu do caminho e ainda dá para trazer de volta: arquivadas e apagadas (Fase 17, item 43). */
@Injectable()
export class TaskArchiveService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly impact: TaskImpactService,
    private readonly events: DomainEventBus,
  ) {}

  async list(now = new Date()): Promise<TaskArchiveView> {
    const [archived, trash] = await Promise.all([
      this.tasks.find({ shelf: 'archived', concluded: false }),
      this.tasks.findTrash(now),
    ]);
    // o modelo do hábito volta junto com a ocorrência: só aparece quando está sozinho
    const seriesInTrash = new Set(trash.map(({ task }) => task.parentRecurringId));
    return {
      archived: archived
        .map((task) => ({ ...toItem(task), since: task.shelvedDay ?? null }))
        .sort((a, b) => String(b.since ?? '').localeCompare(String(a.since ?? ''))),
      trashed: trash
        .filter(({ task }) => !(isSeriesTemplate(task) && seriesInTrash.has(task.id)))
        .map(({ task, deletedAt }) => ({
          ...toItem(task),
          deletedAt,
          daysLeft: Math.max(1, Math.ceil(TRASH_DAYS - (now.getTime() - deletedAt.getTime()) / DAY_MS)),
        })),
    };
  }

  /** Traz de volta uma tarefa arquivada ou apagada. Ela volta ao mural, mesmo que estivesse arquivada ao ser apagada. */
  async restore(id: string, now = new Date()): Promise<TaskRecord> {
    const current = await this.tasks.findById(id);
    if (current) return this.backToBoard(current);

    const entry = (await this.tasks.findTrash(now)).find(({ task }) => task.id === id);
    if (!entry) throw new NotFoundException('Esta tarefa não está mais na lixeira.');

    const seriesId = entry.task.parentRecurringId;
    if (seriesId) await this.restoreSeries(entry.task, seriesId, now);

    const restored = await this.bringBack(entry);
    return this.backToBoard(restored);
  }

  /** O hábito tem uma ocorrência aberta por vez, e a ocorrência depende do modelo para se repetir. */
  private async restoreSeries(task: TaskRecord, seriesId: string, now: Date): Promise<void> {
    if (!task.isConcluded) {
      const series = await this.tasks.find({ recurringSeriesOf: seriesId, concluded: false });
      if (series.some((other) => !isSeriesTemplate(other))) {
        throw new ConflictException('Este hábito já tem uma ocorrência aberta no mural.');
      }
    }
    if (await this.tasks.findById(seriesId)) return;
    const template = (await this.tasks.findTrash(now)).find(({ task: other }) => other.id === seriesId);
    if (template) await this.bringBack(template);
  }

  private async bringBack({ task, links }: TrashedTask): Promise<TaskRecord> {
    let restored = await this.tasks.restoreFromTrash(task.id);
    if (!restored) throw new NotFoundException('Esta tarefa não está mais na lixeira.');

    // o projeto pode ter sido apagado depois (ou junto): a tarefa volta sem projeto
    if (restored.project && !(await this.projects.exists(restored.project))) {
      restored = (await this.tasks.update(restored.id, { project: null })) ?? restored;
    }
    await this.impact.restoreLinksOf(restored.id, links);
    this.events.publish(
      DomainEvents.TaskUpdated,
      new TaskUpdatedEvent(restored, restored.project ?? undefined, undefined),
    );
    return restored;
  }

  private async backToBoard(task: TaskRecord): Promise<TaskRecord> {
    if (task.shelf !== 'archived' && task.shelf !== 'parked') return task;
    return (await this.tasks.update(task.id, { shelf: null, shelvedDay: null })) ?? task;
  }
}
