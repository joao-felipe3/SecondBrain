import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';

import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { ProjectsService } from '../../projects.service';
import { RollingWavePlanningService } from './rolling-wave-planning.service';
import { DeterministicProjectInput } from '../../interfaces/rolling-wave.interface';

import { ReplanTaskDeadlinesResult } from '../../interfaces/rolling-wave.interface';

import { calculateReplannedDeadlines } from './utils/rolling-wave-replan-helpers.util';

@Injectable()
export class RollingWaveService {
  private readonly logger = new Logger(RollingWaveService.name);

  constructor(
    @InjectModel(ProjectWave.name)
    private waveModel: Model<ProjectWaveDocument>,
    private readonly tasks: TaskRepository,
    private readonly projectsService: ProjectsService,
    private readonly rollingWavePlanningService: RollingWavePlanningService,
  ) {}

  async createInitialWaves(
    projectId: string,
    project: DeterministicProjectInput,
  ): Promise<ProjectWave[]> {
    // O tamanho das ondas é definido por horas (ROLLING_WAVE_TARGET_HOURS), não por dias.
    return this.rollingWavePlanningService.createInitialWaves(projectId, project);
  }

  /** Gera as ondas do projeto a partir do prazo e do objetivo dele. Devolve null quando o projeto não existe. */
  async createInitialWavesForProject(projectId: string): Promise<ProjectWave[] | null> {
    const project = await this.projectsService.findOne(projectId);
    if (!project) return null;
    return this.createInitialWaves(projectId, project);
  }

  async getWavesByProject(projectId: string): Promise<ProjectWaveDocument[]> {
    return this.waveModel
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ waveNumber: 1 })
      .exec();
  }

  async updateWaveStatus(
    projectId: string,
    waveId: string,
    status: 'planned' | 'active' | 'completed',
  ): Promise<ProjectWaveDocument | null> {
    if (status === 'active') {
      await this.waveModel.updateMany(
        { projectId: new Types.ObjectId(projectId), status: 'active' },
        { status: 'planned' },
      );
    }

    return this.waveModel
      .findByIdAndUpdate(String(waveId), { status: String(status) }, { returnDocument: 'after' })
      .exec();
  }

  async addTaskToWave(waveId: string, taskId: string): Promise<ProjectWave | null> {
    return this.waveModel
      .findByIdAndUpdate(
        String(waveId),
        { $addToSet: { taskIds: new Types.ObjectId(String(taskId)) } },
        { returnDocument: 'after' },
      )
      .exec();
  }

  async removeTaskFromWave(waveId: string, taskId: string): Promise<ProjectWave | null> {
    return this.waveModel
      .findByIdAndUpdate(
        waveId,
        { $pull: { taskIds: new Types.ObjectId(taskId) } },
        { returnDocument: 'after' },
      )
      .exec();
  }

  async getCurrentWave(projectId: string): Promise<ProjectWaveDocument | null> {
    return this.waveModel
      .findOne({
        projectId: new Types.ObjectId(projectId),
        status: 'active',
      })
      .exec();
  }

  async advanceToNextWave(projectId: string): Promise<ProjectWaveDocument | null> {
    const currentWave = await this.getCurrentWave(projectId);
    if (currentWave) {
      const waveId = String(currentWave._id);
      if (waveId) {
        await this.updateWaveStatus(projectId, waveId, 'completed');
      }
    }

    const waves = await this.getWavesByProject(projectId);
    const plannedWave = waves.find((w) => w.status === 'planned');

    if (plannedWave) {
      const waveId = String(plannedWave._id);
      if (waveId) {
        return this.updateWaveStatus(projectId, waveId, 'active');
      }
    }

    return null;
  }

  async replanTaskDeadlines(projectId: string): Promise<ReplanTaskDeadlinesResult> {
    const waves = (await this.getWavesByProject(projectId)).sort(
      (left, right) => left.waveNumber - right.waveNumber,
    );

    if (waves.length === 0) {
      return {
        updatedCount: 0,
        skippedConcludedCount: 0,
        waveCount: 0,
        summaries: [],
      };
    }

    const uniqueTaskIds = Array.from(
      new Set(
        waves.flatMap((wave) =>
          (wave.taskIds || [])
            .map((taskId) => String(taskId))
            .filter((taskId) => Types.ObjectId.isValid(taskId)),
        ),
      ),
    );

    if (uniqueTaskIds.length === 0) {
      return {
        updatedCount: 0,
        skippedConcludedCount: 0,
        waveCount: waves.length,
        summaries: waves.map((wave) => ({
          waveNumber: wave.waveNumber,
          updatedTasks: 0,
          skippedConcludedTasks: 0,
          effectiveStartDate: null,
          effectiveEndDate: null,
        })),
      };
    }

    const tasks = await this.tasks.find({ projectId, ids: uniqueTaskIds });

    const result = calculateReplannedDeadlines({
      waves,
      tasks,
      now: new Date(),
    });

    if (result.changes.length > 0) {
      await this.tasks.updateEach(result.changes);
      await this.projectsService.recalculateProjectStats(projectId);
    }

    this.logger.debug(
      `[REPLAN_DEADLINES] Projeto ${projectId}: ${result.updatedCount} tarefas atualizadas em ${waves.length} ondas`,
    );

    return {
      updatedCount: result.updatedCount,
      skippedConcludedCount: result.skippedConcludedCount,
      waveCount: waves.length,
      summaries: result.summaries,
    };
  }
}
