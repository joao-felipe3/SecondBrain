import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectRecord } from '../../domain/project.types';
import { ProjectRepository } from '../../repositories/project.repository';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { asText, wbsPackages } from '../../utils/wbs-packages.util';
import { estimateTaskHours, packageSessions, remainingWork } from '../strategy/utils/pace.util';

const pct = (part: number, total: number) =>
  total > 0 ? Math.min(100, +((part / total) * 100).toFixed(2)) : 0;

@Injectable()
export class ProjectStatsService {
  private readonly logger = new Logger(ProjectStatsService.name);

  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    @InjectModel('WBSNode')
    private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectProgress.name)
    private readonly progressModel: Model<ProjectProgressDocument>,
  ) {}

  /**
   * Recálculo por projeto: um de cada vez, para um cálculo velho não gravar por cima de um novo. Quem chega com um
   * recálculo rodando espera o próximo, e os que chegam juntos dividem esse próximo (lê o banco depois de todos).
   */
  private readonly recalculating = new Map<
    string,
    { running: Promise<unknown>; next?: Promise<ProjectRecord | null> }
  >();

  /**
   * Soma (ou, com valor negativo, desfaz) horas trabalhadas e recalcula o progresso. A soma é feita no banco num passo
   * só: o teste de carga (Fase 7, item 13) mostrou que ler, somar e gravar perdia conclusões feitas ao mesmo tempo.
   */
  async incrementHoursWorked(id: string, hours: number): Promise<ProjectRecord> {
    const saved = await this.projects.addHoursWorked(id, hours);
    if (!saved) {
      throw new NotFoundException(`Project with id ${id} not found`);
    }
    return (await this.recalculateProjectStats(id)) ?? saved;
  }

  recalculateProjectStats(projectId: string): Promise<ProjectRecord | null> {
    const key = String(projectId);
    const slot = this.recalculating.get(key);
    if (slot?.next) return slot.next;

    const start = (): Promise<ProjectRecord | null> => {
      const run = this.recalculateNow(projectId);
      const settle = () => {
        const current = this.recalculating.get(key);
        // com um próximo na fila, é ele quem assume a vaga quando começar
        if (current?.running === run && !current.next) this.recalculating.delete(key);
      };
      void run.then(settle, settle);
      return run;
    };

    if (!slot) {
      const run = start();
      this.recalculating.set(key, { running: run });
      return run;
    }
    const next = slot.running
      .then(
        () => undefined,
        () => undefined,
      )
      .then(() => {
        const current = this.recalculating.get(key);
        if (current) current.next = undefined;
        const run = start();
        if (current) current.running = run;
        else this.recalculating.set(key, { running: run });
        return run;
      });
    slot.next = next;
    return next;
  }

  private async recalculateNow(projectId: string): Promise<ProjectRecord | null> {
    if (
      !projectId ||
      projectId === 'null' ||
      projectId === 'undefined' ||
      !Types.ObjectId.isValid(projectId)
    ) {
      const sanitizedProjectId = String(projectId).replace(/[\r\n]/g, '');
      this.logger.warn(`recalculateProjectStats: ID inválido ignorado: ${sanitizedProjectId}`);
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
