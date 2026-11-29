import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectDocument } from '../../schemas/project.schema';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { TasksService } from '../../../tasks/tasks.service';
import { CPMService } from '../../../tasks/services/dependencies';
import { asText, wbsPackages } from '../../../tasks/services/traceability/utils/rtm-scope.util';
import { NextSteps, PaceForecast, PaceTask, buildNextSteps, buildPaceForecast } from './utils/pace.util';

/** Mesma estimativa de horas da tarefa usada no Frontend (PERT → pomodoros → 1h). */
export function estimateTaskHours(task: {
  pertExpectedMinutes?: number;
  pomodorosPlanned?: number;
}): number {
  if (typeof task.pertExpectedMinutes === 'number' && task.pertExpectedMinutes > 0) {
    return task.pertExpectedMinutes / 60;
  }
  if (typeof task.pomodorosPlanned === 'number' && task.pomodorosPlanned > 0) {
    return task.pomodorosPlanned * 0.5;
  }
  return 1;
}

export interface PaceOverview {
  forecast: PaceForecast;
  nextSteps: NextSteps;
}

/** Página "Ritmo & Prazo": previsão de término do projeto inteiro e a fila de próximos passos. */
@Injectable()
export class PaceService {
  constructor(
    @InjectModel('Project') private readonly projectModel: Model<ProjectDocument>,
    @InjectModel('WBSNode') private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>,
    @InjectModel(ProjectProgress.name) private readonly progressModel: Model<ProjectProgressDocument>,
    private readonly tasksService: TasksService,
    private readonly cpmService: CPMService,
  ) {}

  async getOverview(projectId: string, now = new Date()): Promise<PaceOverview> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    const project = await this.projectModel.findById(projectId).lean();
    if (!project) throw new NotFoundException('Projeto não encontrado');

    const [nodes, waves, progress, tasks, dependencies] = await Promise.all([
      this.wbsNodeModel.find({ projectId: String(projectId) }).lean(),
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .lean(),
      this.progressModel.find({ projectId: new Types.ObjectId(projectId) }).lean(),
      this.tasksService.findByProjectId(projectId),
      this.cpmService.getDependencies(projectId),
    ]);

    const waveOfTask = new Map<string, number>();
    for (const w of waves) {
      for (const id of w.taskIds || []) waveOfTask.set(asText(id), w.waveNumber);
    }

    const paceTasks: PaceTask[] = tasks.map((t) => {
      const id = String(t.id ?? '');
      const waveNumber = waveOfTask.get(id);
      return {
        id,
        name: t.name || 'Tarefa',
        parentWbsNodeId: t.parentWbsNodeId ? String(t.parentWbsNodeId) : undefined,
        isConcluded: Boolean(t.isConcluded),
        hours: estimateTaskHours(t),
        ...(typeof t.priority === 'number' ? { priority: t.priority } : {}),
        ...(t.createdAt ? { createdAt: new Date(t.createdAt) } : {}),
        ...(waveNumber !== undefined ? { waveNumber } : {}),
      };
    });

    const smart = (project as { smartObjective?: { deadline?: Date; weeklyHours?: number } })
      .smartObjective;
    const rawDeadline = smart?.deadline ?? (project as { deadline?: Date }).deadline;
    const packages = wbsPackages(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
        id: asText(n._id),
        name: asText(n.name),
        parentId: asText(n.parentId) || null,
        estimatedHours: Number(n.estimatedHours) || 0,
      })),
    );

    const forecast = buildPaceForecast({
      now,
      deadline: rawDeadline ? new Date(rawDeadline) : null,
      weeklyPlanned: Number(smart?.weeklyHours) || 0,
      packages: packages.map((p) => ({ id: p.id, hours: p.estimatedHours })),
      tasks: paceTasks,
      progress: progress.map((e) => ({ date: new Date(e.date), hours: Number(e.completedHours) || 0 })),
      waves: waves.map((w) => ({
        waveNumber: w.waveNumber,
        startDate: new Date(w.startDate),
        endDate: new Date(w.endDate),
        status: w.status,
      })),
    });

    const nextSteps = buildNextSteps(
      paceTasks,
      dependencies.map((d) => ({
        taskId: String(d.taskId),
        dependsOnTaskId: String(d.dependsOnTaskId),
      })),
    );

    return { forecast, nextSteps };
  }
}
