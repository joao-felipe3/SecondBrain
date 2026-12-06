import { Injectable, BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { ProjectPatch, ProjectRecord } from './domain/project.types';
import { ProjectRepository } from './repositories/project.repository';
import type { GanttDataResponse } from './dto/gantt.dto';
import type { PertDiagramDataResponse } from './dto/pert-diagram.dto';
import { GanttService, PertDiagramService } from './services/visualization';
import { ProjectStatsService } from './services/execution';

@Injectable()
export class ProjectsService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly ganttService: GanttService,
    private readonly pertDiagramService: PertDiagramService,
    private readonly projectStatsService: ProjectStatsService,
  ) {}

  async getGanttData(
    projectId: string,
    options?: { includeCompleted?: boolean },
  ): Promise<GanttDataResponse> {
    return this.ganttService.getGanttData(projectId, options);
  }

  async getPertDiagramData(
    projectId: string,
    options?: { includeCompleted?: boolean },
  ): Promise<PertDiagramDataResponse> {
    return this.pertDiagramService.getPertDiagramData(projectId, options);
  }

  async getTasksForProject(projectId: string): Promise<TaskRecord[]> {
    if (
      !projectId ||
      projectId === 'null' ||
      projectId === 'undefined' ||
      !Types.ObjectId.isValid(projectId)
    ) {
      throw new BadRequestException(`ID inválido: ${projectId}`);
    }
    return this.tasks.find({ projectId });
  }

  /** Tarefas do projeto na ordem do mural, opcionalmente só de um status. */
  async getMicroTasks(projectId: string, status?: string): Promise<TaskRecord[]> {
    return this.tasks.find(
      { projectId, ...(status ? { status: String(status) } : {}) },
      {
        sort: [
          ['kanbanOrder', 1],
          ['priority', -1],
          ['deadline', 1],
        ],
      },
    );
  }

  async create(dto: CreateProjectDto): Promise<ProjectRecord> {
    return this.projects.create(dto);
  }

  /**
   * O projeto padrão das tarefas do dia a dia ("lavar a louça"): um só, criado na primeira vez que é pedido.
   * Não tem prazo de verdade, ondas nem WBS; as telas de metas o escondem.
   */
  async ensureRoutineProject(): Promise<ProjectRecord> {
    const now = new Date();
    const farAway = new Date(now);
    farAway.setFullYear(farAway.getFullYear() + 100);
    return this.projects.findOrCreate(
      { kind: 'routine' },
      {
        kind: 'routine',
        name: 'Cotidiano',
        description: 'Tarefas do dia a dia, sem prazo próprio.',
        color: '#8a6d3b',
        startDate: now,
        deadline: farAway,
        plannedHours: 0,
        shortTermGoal: '-',
        midTermGoal: '-',
        longTermGoal: '-',
        status: 'active',
      },
    );
  }

  async findAll(): Promise<ProjectRecord[]> {
    return await this.projects.find();
  }

  async findOne(id: string): Promise<ProjectRecord | null> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return await this.projects.findById(id);
  }

  async update(id: string, dto: UpdateProjectDto): Promise<ProjectRecord | null> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return this.projects.update(id, dto as unknown as ProjectPatch);
  }

  async remove(id: string): Promise<boolean> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return this.projects.delete(id);
  }

  async removeWithOptions(
    id: string,
    deleteTasks: boolean,
  ): Promise<{ deleted: boolean; tasksAffected: number }> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }

    const project = await this.projects.findById(id);
    if (!project) return { deleted: false, tasksAffected: 0 };
    if (project.kind === 'routine') {
      throw new BadRequestException(
        'O projeto Cotidiano é o padrão das tarefas avulsas e não pode ser apagado.',
      );
    }

    const tasksAffected = await this.tasks.count({ projectId: id });

    if (deleteTasks) {
      await this.tasks.deleteMany({ projectId: id });
    } else {
      await this.tasks.updateMany({ projectId: id }, { project: null });
    }

    return { deleted: await this.projects.delete(id), tasksAffected };
  }

  async incrementHoursWorked(id: string, hours: number): Promise<ProjectRecord> {
    if (!id || id === 'null' || id === 'undefined' || !Types.ObjectId.isValid(id)) {
      throw new BadRequestException(`ID inválido: ${id}`);
    }
    return this.projectStatsService.incrementHoursWorked(id, hours);
  }

  async addTaskToProject(projectId: string, taskId: string): Promise<void> {
    await this.projects.linkTask(projectId, taskId);
  }

  async removeTaskFromProject(projectId: string, taskId: string): Promise<void> {
    await this.projects.unlinkTask(projectId, taskId);
  }

  async moveTaskToProject(taskId: string, oldProjectId: string, newProjectId: string): Promise<void> {
    if (oldProjectId) {
      await this.removeTaskFromProject(oldProjectId, taskId);
      await this.recalculateProjectStats(oldProjectId);
    }
    await this.addTaskToProject(newProjectId, taskId);
    await this.recalculateProjectStats(newProjectId);
  }

  async recalculateProjectStats(projectId: string): Promise<ProjectRecord | null> {
    return this.projectStatsService.recalculateProjectStats(projectId);
  }
}
