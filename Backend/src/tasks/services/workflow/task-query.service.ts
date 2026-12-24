import { BadRequestException, Injectable } from '@nestjs/common';
import { FindByProjectIdOptionsDto } from '../../dto/query/find-by-project-id-options.dto';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';

/**
 * Leituras de tarefa usadas pelos casos de uso (Fase 7, B-04). Sai da fachada `TasksService`, que só repassa, para os
 * serviços novos não dependerem dela (a fachada importa esses serviços, e o caminho de volta fechava um ciclo).
 */
@Injectable()
export class TaskQueryService {
  constructor(private readonly taskRepository: TaskRepository) {}

  async findByProjectId(projectId: string, opts?: FindByProjectIdOptionsDto): Promise<TaskRecord[]> {
    if (!projectId || projectId === 'null' || projectId === 'undefined') {
      throw new BadRequestException(`Project ID inválido: ${projectId}`);
    }
    const taskIds = Array.isArray(opts?.taskIds) ? opts.taskIds : [];
    return await this.taskRepository.find({
      projectId,
      ...(taskIds.length > 0 ? { ids: taskIds } : {}),
      ...(opts?.parentWbsNodeId ? { parentWbsNodeId: String(opts.parentWbsNodeId) } : {}),
    });
  }

  /** As tarefas de vários projetos numa consulta só. */
  async findByProjectIds(projectIds: string[]): Promise<TaskRecord[]> {
    return projectIds.length ? this.taskRepository.find({ projectIds }) : [];
  }

  async findOne(id: string): Promise<TaskRecord | null> {
    if (!id || id === 'null' || id === 'undefined') {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return await this.taskRepository.findById(id);
  }
}
