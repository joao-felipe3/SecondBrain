import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectDocument } from '../../schemas/project.schema';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { TaskDocument } from '../../../tasks/schemas/task.schema';
import { asText, wbsPackages } from '../../../tasks/services/traceability/utils/rtm-scope.util';
import { estimateTaskHours, packageSessions, remainingWork } from '../strategy/utils/pace.util';

const pct = (part: number, total: number) =>
  total > 0 ? Math.min(100, +((part / total) * 100).toFixed(2)) : 0;

@Injectable()
export class ProjectStatsService {
  constructor(
    @InjectModel('Project')
    private readonly projectModel: Model<ProjectDocument>,
    @InjectModel('Task')
    private readonly taskModel: Model<TaskDocument>,
    @InjectModel('WBSNode')
    private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectProgress.name)
    private readonly progressModel: Model<ProjectProgressDocument>,
  ) {}

  /** Soma (ou, com valor negativo, desfaz) horas trabalhadas e recalcula o progresso */
  async incrementHoursWorked(id: string, hours: number): Promise<ProjectDocument> {
    const project = await this.projectModel.findById(id);
    if (!project) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
    project.totalHoursWorked = Math.max(0, (project.totalHoursWorked || 0) + hours);
    const saved = await project.save();
    return (await this.recalculateProjectStats(id)) ?? saved;
  }

  async recalculateProjectStats(projectId: string): Promise<ProjectDocument | null> {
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

    const project = await this.projectModel.findById(projectId).exec();
    if (!project) {
      return null;
    }

    const tasks = await this.taskModel.find({ project: projectId }).exec();

    project.experience = tasks.reduce((sum, task) => sum + (task.experience || 0), 0);
    project.reward = tasks.reduce((sum, task) => sum + (task.prize || 0), 0);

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
      project.plannedHours = +work.totalHours.toFixed(2);
      project.progressPercentage = pct(work.doneHours, work.totalHours);
    } else {
      // Sem WBS, as tarefas são todo o escopo conhecido
      project.plannedHours = tasks.reduce((sum, task) => sum + (task.pomodorosPlanned || 0) * 0.5, 0);
      project.progressPercentage = pct(project.totalHoursWorked || 0, project.plannedHours);
    }

    return await project.save();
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
