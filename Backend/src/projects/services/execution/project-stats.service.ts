import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectRecord } from '../../domain/project.types';
import { ProjectRepository } from '../../repositories/project.repository';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { asText, wbsPackages } from '../../../tasks/services/traceability/utils/rtm-scope.util';
import { estimateTaskHours, packageSessions, remainingWork } from '../strategy/utils/pace.util';

const pct = (part: number, total: number) =>
  total > 0 ? Math.min(100, +((part / total) * 100).toFixed(2)) : 0;

@Injectable()
export class ProjectStatsService {
  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    @InjectModel('WBSNode')
    private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectProgress.name)
    private readonly progressModel: Model<ProjectProgressDocument>,
  ) {}

  /** Soma (ou, com valor negativo, desfaz) horas trabalhadas e recalcula o progresso */
  async incrementHoursWorked(id: string, hours: number): Promise<ProjectRecord> {
    const project = await this.projects.findById(id);
    if (!project) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
    const saved = (await this.projects.update(id, {
      totalHoursWorked: Math.max(0, (project.totalHoursWorked || 0) + hours),
    })) as ProjectRecord;
    return (await this.recalculateProjectStats(id)) ?? saved;
  }

  async recalculateProjectStats(projectId: string): Promise<ProjectRecord | null> {
    if (
      !projectId ||
      projectId === 'null' ||
      projectId === 'undefined' ||
      !Types.ObjectId.isValid(projectId)
    ) {
      const sanitizedProjectId = String(projectId).replace(/[\r\n]/g, '');
      console.warn(`recalculateProjectStats: ID inválido ignorado: ${sanitizedProjectId}`);
      return null;
    }

    const project = await this.projects.findById(projectId);
    if (!project) {
      return null;
    }

    // A soma de experience e reward das tarefas saiu: a recompensa vem só do jogo (P-06 da Fase 7)
    const tasks = await this.tasks.find({ projectId });
    let plannedHours: number;
    let progressPercentage: number;

    const packages = await this.fetchPackages(projectId);
    if (packages.some((p) => p.hours > 0)) {
      // Com WBS, a base é o projeto inteiro (mesma conta de "Ritmo & Prazo"): no Rolling Wave as
      // tarefas só existem para a onda atual e a seguinte, e medir contra elas inflava o progresso
      const progress = await this.progressModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .lean();
      const work = remainingWork(
        packages,
        tasks.map((t) => ({
          parentWbsNodeId: t.parentWbsNodeId ? String(t.parentWbsNodeId) : undefined,
          isConcluded: Boolean(t.isConcluded),
          hours: estimateTaskHours(t),
        })),
        packageSessions(progress),
      );
      plannedHours = +work.totalHours.toFixed(2);
      progressPercentage = pct(work.doneHours, work.totalHours);
    } else {
      // Sem WBS, as tarefas são todo o escopo conhecido
      plannedHours = tasks.reduce((sum, task) => sum + (task.pomodorosPlanned || 0) * 0.5, 0);
      progressPercentage = pct(project.totalHoursWorked || 0, plannedHours);
    }

    return await this.projects.update(projectId, { plannedHours, progressPercentage });
  }

  private async fetchPackages(projectId: string): Promise<Array<{ id: string; hours: number }>> {
    const nodes = await this.wbsNodeModel.find({ projectId: String(projectId) }).lean();
    return wbsPackages(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
        id: asText(n._id),
        name: asText(n.name),
        parentId: asText(n.parentId) || null,
        estimatedHours: Number(n.estimatedHours) || 0,
      })),
    ).map((p) => ({ id: p.id, hours: p.estimatedHours }));
  }
}
