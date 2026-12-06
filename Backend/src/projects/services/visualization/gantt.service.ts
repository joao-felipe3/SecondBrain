import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectRecord } from '../../domain/project.types';
import { TaskRecord } from '../../../tasks/domain/task.types';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { ProjectWave, type ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { CPMService } from '../../../tasks/services/dependencies';
import { TaskDependency } from '../../../tasks/entities/task-dependency.entity';
import type { GanttDataResponse, GanttQueryOptions } from '../../dto/gantt.dto';
import * as ganttHelpers from './utils/gantt-helpers.util';

@Injectable()
export class GanttService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    @InjectModel(ProjectWave.name)
    private readonly waveModel: Model<ProjectWaveDocument>,
    private readonly cpmService: CPMService,
  ) {}

  async getGanttData(projectId: string, options?: GanttQueryOptions): Promise<GanttDataResponse> {
    const project = await this.validateAndGetProject(projectId);
    const includeCompleted = options?.includeCompleted ?? true;
    const [tasks, dependencies, waves] = await this.fetchGanttRawData(projectId, includeCompleted);

    const taskNodes = ganttHelpers.buildTaskNodes({
      tasks,
      dependencies,
      normalizeRelationship: (rel) => this.cpmService.normalizeRelationship(rel),
    });
    const analysis = this.cpmService.calculateCriticalPath(taskNodes);

    const waveByTaskId = ganttHelpers.mapWavesByTaskId(waves);
    const fallbackProjectStart = ganttHelpers.calculateFallbackProjectStart(project, waves[0]);
    const metricsById = ganttHelpers.mapMetricsByTaskId(analysis.tasksByImpact);

    const taskItems = ganttHelpers.mapTaskItems({
      tasks,
      metricsById,
      waveByTaskId,
      project,
    });
    const dependencyItems = ganttHelpers.mapDependencyItems(dependencies);

    const { criticalPath, alerts, diagnostics, packageCriticality, projectDuration } = analysis;

    return {
      projectId,
      projectName: project.name || 'Projeto',
      projectStartDate: fallbackProjectStart.toISOString(),
      projectDeadline: project.deadline?.toISOString() ?? null,
      projectDurationHours: ganttHelpers.round2(projectDuration),
      tasks: taskItems,
      dependencies: dependencyItems,
      criticalPath,
      alerts,
      diagnostics,
      packageCriticality,
    };
  }

  private async validateAndGetProject(projectId: string): Promise<ProjectRecord> {
    if (
      !projectId ||
      projectId === 'null' ||
      projectId === 'undefined' ||
      !Types.ObjectId.isValid(projectId)
    ) {
      throw new BadRequestException(`ID inválido: ${projectId}`);
    }

    const project = await this.projects.findById(projectId);
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return project;
  }

  private async fetchGanttRawData(
    projectId: string,
    includeCompleted: boolean,
  ): Promise<[TaskRecord[], TaskDependency[], ProjectWaveDocument[]]> {
    return Promise.all([
      this.tasks.find({ projectId, ...(includeCompleted ? {} : { concluded: false }) }),
      this.cpmService.getDependencies(projectId),
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .exec(),
    ]);
  }
}
