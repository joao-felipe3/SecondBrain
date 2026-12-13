import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { ProjectRepository } from '../../repositories/project.repository';
import { ProjectWave } from '../../schemas/project-wave.schema';
import { computeNarrativeLandmarks, type NarrativeProgressView } from './narrative-progress.util';

@Injectable()
export class NarrativeProgressService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWave>,
  ) {}

  async getLandmarks(projectId: string): Promise<NarrativeProgressView> {
    const project = await this.projects.findById(projectId);
    if (!project) {
      throw new NotFoundException(`Projeto "${projectId}" não encontrado.`);
    }

    const [waves, tasks] = await Promise.all([
      this.waveModel.find({ projectId }).sort({ order: 1 }).lean().exec(),
      this.tasks.find({ projectId }),
    ]);

    const bossTask = tasks.find((t) => Boolean(t.milestoneId) && t.status !== 'done');
    return computeNarrativeLandmarks({
      projectId,
      narrativeMode: project.narrativeMode ?? 'journey',
      waves: waves.map((w) => ({ status: w.status })),
      tasks: tasks.map((t) => ({
        status: t.status,
        milestoneId: t.milestoneId ?? null,
        difficult: t.difficult,
      })),
      bossGateUnlocked: !bossTask,
    });
  }
}
