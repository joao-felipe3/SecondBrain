import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { TaskDependency, TaskDependencyDocument } from '../../schemas/task-dependency.schema';
import type { TrashedLink } from '../../schemas/task-trash.schema';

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

  /**
   * Apaga as dependências que citam a tarefa excluída; senão ficariam apontando para nada. Elas vão para a lixeira com a
   * tarefa. Repetir não muda nada: na segunda vez não há o que guardar.
   */
  async removeLinksOf(taskId: string): Promise<void> {
    const filter = { $or: [{ taskId }, { dependsOnTaskId: taskId }] };
    const links = (await this.dependencyModel.find(filter).lean().exec()) as unknown as TrashedLink[];
    if (links.length === 0) return;
    await this.tasks.keepTrashedLinks(taskId, links);
    await this.dependencyModel.deleteMany(filter).exec();
  }

  /**
   * Refaz as dependências da tarefa que voltou da lixeira. Se a outra ponta também está apagada, o vínculo espera por
   * ela; se nesse meio-tempo surgiu o caminho contrário, ele não volta, porque fecharia um ciclo.
   */
  async restoreLinksOf(taskId: string, links: TrashedLink[]): Promise<void> {
    for (const link of links) {
      const otherId = link.taskId === taskId ? link.dependsOnTaskId : link.taskId;
      if (!(await this.tasks.findById(otherId))) {
        await this.tasks.keepTrashedLinks(otherId, [link]);
        continue;
      }
      if (await this.dependsOn(link.dependsOnTaskId, link.taskId)) continue;
      const { taskId: from, dependsOnTaskId } = link;
      const exists = await this.dependencyModel.exists({ taskId: from, dependsOnTaskId }).exec();
      if (!exists) await this.dependencyModel.create(link);
    }
  }

  /** `from` depende de `target`, direta ou indiretamente? */
  private async dependsOn(from: string, target: string): Promise<boolean> {
    const seen = new Set<string>();
    let level = [from];
    while (level.length > 0) {
      if (level.includes(target)) return true;
      for (const id of level) seen.add(id);
      const links = await this.dependencyModel
        .find({ taskId: { $in: level } })
        .lean()
        .exec();
      level = links.map((link) => String(link.dependsOnTaskId)).filter((id) => !seen.has(id));
    }
    return false;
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
