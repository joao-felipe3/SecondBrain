import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { TaskDependency, TaskDependencyDocument } from '../../schemas/task-dependency.schema';

export interface ImpactedTask {
  id: string;
  name: string;
  deadline: Date | null;
  /** `true`: depende direto da tarefa; `false`: depende de outra que depende dela. */
  direct: boolean;
}

export interface TaskImpact {
  taskId: string;
  /** Tarefas abertas "rio abaixo": as que esperam por esta, direta ou indiretamente. */
  dependents: ImpactedTask[];
  /** Subtarefas abertas, que ficariam sem a tarefa principal. */
  subtasks: Array<{ id: string; name: string }>;
}

const isOpen = (task: TaskRecord) => !task.isConcluded && task.status !== 'done';

/** O que é afetado quando uma tarefa é excluída ou adiada (Fase 2, requisito 12). */
@Injectable()
export class TaskImpactService {
  constructor(
    private readonly tasks: TaskRepository,
    @InjectModel(TaskDependency.name)
    private readonly dependencyModel: Model<TaskDependencyDocument>,
  ) {}

  async describe(taskId: string): Promise<TaskImpact> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException(`Task with id ${taskId} not found`);

    const [dependents, children] = await Promise.all([
      this.downstream(taskId),
      this.tasks.find({ parentTaskId: taskId }),
    ]);

    return {
      taskId,
      dependents,
      subtasks: children.filter(isOpen).map(({ id, name }) => ({ id, name })),
    };
  }

  /** Apaga as dependências que citam a tarefa excluída; senão ficariam apontando para nada. */
  async removeLinksOf(taskId: string): Promise<void> {
    await this.dependencyModel.deleteMany({ $or: [{ taskId }, { dependsOnTaskId: taskId }] }).exec();
  }

  /**
   * Percorre o grafo por níveis. Uma tarefa já concluída não espera por mais nada, então o caminho para nela. `seen`
   * também protege de ciclos.
   */
  private async downstream(rootId: string): Promise<ImpactedTask[]> {
    const seen = new Set([rootId]);
    const impacted: ImpactedTask[] = [];
    let level = [rootId];

    while (level.length > 0) {
      const links = await this.dependencyModel
        .find({ dependsOnTaskId: { $in: level } })
        .lean()
        .exec();
      const nextIds = [...new Set(links.map((link) => String(link.taskId)))].filter(
        (id) => !seen.has(id),
      );
      if (nextIds.length === 0) break;
      nextIds.forEach((id) => seen.add(id));

      const open = (await this.tasks.find({ ids: nextIds })).filter(isOpen);
      const direct = level[0] === rootId;
      for (const task of open) {
        impacted.push({ id: task.id, name: task.name, deadline: task.deadline ?? null, direct });
      }
      level = open.map((task) => task.id);
    }

    return impacted;
  }
}
