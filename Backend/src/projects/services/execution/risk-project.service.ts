import { Injectable, Logger } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { TasksService } from '../../../tasks/tasks.service';
import { PaceService } from '../strategy/pace.service';
import { asText, wbsPackages } from '../../utils/wbs-packages.util';
import { RiskProjectContext } from './utils/risk-context.util';

/** Onda atual: a ativa ou, sem ativa, a primeira ainda não concluída */
export function currentWaveOf<W extends { status: string }>(waves: W[]): W | undefined {
  return waves.find((w) => w.status === 'active') ?? waves.find((w) => w.status !== 'completed');
}

/** Nome curto da tarefa de mitigação (o mural mostra o título em poucas linhas) */
export function mitigationTaskName(action: string, description: string): string {
  const base = (action || description || 'Mitigar risco').trim().replace(/\s+/g, ' ');
  return base.length > 90 ? `${base.slice(0, 87).trimEnd()}…` : base;
}

/**
 * Ponte entre os riscos e o resto do projeto: monta o contexto real para a IA e transforma a ação
 * de mitigação de um risco numa micro-tarefa da onda atual.
 */
@Injectable()
export class RiskProjectService {
  private readonly logger = new Logger(RiskProjectService.name);

  constructor(
    private readonly projects: ProjectRepository,
    @InjectModel('WBSNode') private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>,
    private readonly tasksService: TasksService,
    private readonly paceService: PaceService,
  ) {}

  async buildContext(projectId: string, note?: string): Promise<RiskProjectContext | null> {
    if (!Types.ObjectId.isValid(projectId)) return null;
    const project = await this.projects.findById(projectId);
    if (!project) return null;

    const [nodes, waves] = await Promise.all([
      this.wbsNodeModel.find({ projectId: String(projectId) }).lean(),
      this.waveModel
        .find({ projectId: new Types.ObjectId(projectId) })
        .sort({ waveNumber: 1 })
        .lean(),
    ]);

    // O ritmo é um extra: se falhar, a avaliação segue sem ele
    let pace: RiskProjectContext['pace'];
    try {
      const { forecast } = await this.paceService.getOverview(projectId);
      pace = {
        status: forecast.status,
        remainingHours: forecast.remainingHours,
        weeklyPlanned: forecast.weeklyPlanned,
        weeklyActual: forecast.weeklyActual,
        slackWeeks: forecast.slackWeeksActual ?? forecast.slackWeeksPlanned,
      };
    } catch (error) {
      this.logger.warn(`Ritmo indisponível para o contexto de riscos: ${String(error)}`);
    }

    const p = project as unknown as {
      name?: string;
      description?: string;
      deadline?: Date;
      smartObjective?: {
        summary?: string;
        deadline?: Date;
        weeklyHours?: number;
        effort?: { likelyHours?: number };
      };
    };
    const deadline = p.smartObjective?.deadline ?? p.deadline;
    const packages = wbsPackages(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
        id: asText(n._id),
        name: asText(n.name),
        parentId: asText(n.parentId) || null,
        estimatedHours: Number(n.estimatedHours) || 0,
      })),
    );

    return {
      name: p.name || 'Projeto',
      ...(p.description ? { description: p.description } : {}),
      smart: {
        summary: p.smartObjective?.summary,
        deadline: deadline ? new Date(deadline).toISOString() : null,
        weeklyHours: Number(p.smartObjective?.weeklyHours) || undefined,
        effortHours: Number(p.smartObjective?.effort?.likelyHours) || undefined,
      },
      waves: { total: waves.length, current: currentWaveOf(waves)?.waveNumber ?? null },
      packages: packages.map((pkg) => ({ name: pkg.name, hours: pkg.estimatedHours })),
      ...(pace ? { pace } : {}),
      ...(note?.trim() ? { note } : {}),
    };
  }

  /** Cria a micro-tarefa da ação de mitigação na onda atual (quando houver) */
  async createMitigationTask(
    projectId: string,
    risk: { description: string; trigger?: string | null; mitigationPlan?: string | null },
  ): Promise<{ taskId: string; waveNumber: number | null }> {
    const waves = await this.waveModel
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ waveNumber: 1 })
      .lean();
    const wave = currentWaveOf(waves);

    const description = [
      `Risco: ${risk.description}`,
      risk.trigger ? `Sinal de alerta: ${risk.trigger}` : '',
      risk.mitigationPlan ? `Ação: ${risk.mitigationPlan}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const task = await this.tasksService.create({
      name: mitigationTaskName(risk.mitigationPlan || '', risk.description),
      description,
      project: projectId,
      pomodorosPlanned: 1,
      priority: 2,
      ...(wave ? { waveId: String(wave._id) } : {}),
    });
    // marcada à parte: o campo não está no DTO de criação, então nenhum cliente o envia
    await this.tasksService.markAsPrevention(String(task._id));

    if (wave) {
      await this.waveModel.updateOne({ _id: wave._id }, { $addToSet: { taskIds: task._id } });
    }
    return { taskId: String(task._id), waveNumber: wave?.waveNumber ?? null };
  }
}
