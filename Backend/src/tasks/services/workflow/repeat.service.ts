import { Injectable } from '@nestjs/common';
import { ProjectRepository } from '../../../projects/repositories/project.repository';
import type { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { nextRepeatDraft } from './utils/repeat.utils';
import { TasksWriteService } from './write.service';

/** Repetição comum ("todo ano", "N dias depois de concluir"): cria a próxima quando a atual é concluída. */
@Injectable()
export class TasksRepeatService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly projects: ProjectRepository,
    private readonly write: TasksWriteService,
  ) {}

  /** Pode ser chamada de novo sem duplicar (um evento reprocessado). */
  async createNext(taskId: string, now: Date = new Date()): Promise<TaskRecord | null> {
    const task = await this.tasks.findById(taskId);
    if (!task?.repeat || !task.isConcluded || task.recurringRule) return null;
    if (await this.tasks.findOne({ repeatedFrom: task.id })) return null;

    const draft = nextRepeatDraft({ ...task, repeat: task.repeat }, now);
    // o projeto foi apagado: a tarefa continua se repetindo, sem ele
    if (draft.project && !(await this.projects.exists(draft.project))) draft.project = undefined;
    return this.write.createTaskCore(draft);
  }
}
