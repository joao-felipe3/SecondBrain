import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectRepository } from '../../repositories/project.repository';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Risk, RiskDocument, RiskResponse } from '../../schemas/risk.schema';
import { ProjectWave, ProjectWaveDocument } from '../../schemas/project-wave.schema';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { TasksRecurringService } from '../../../tasks/services/workflow/recurring.service';
import { asText, wbsPackages } from '../../utils/wbs-packages.util';
import { RespondRiskDto } from '../../dto/risk.dto';
import { RiskProjectService, currentWaveOf, mitigationTaskName } from './risk-project.service';
import { RiskSignal, SignalReading, evaluateSignal, normalizeSignal } from './utils/risk-signal.util';

const DAY = 24 * 60 * 60 * 1000;
export const DEFAULT_REVIEW_WEEKS = 12;
/** Respostas em que o sinal do risco é acompanhado */
const MONITORED: RiskResponse[] = ['watch', 'habit', 'plan', 'once'];

/** Onde o risco aparece na tela: o que dispara primeiro, depois o que decidir, vigiar e arquivo */
export type RiskBucket = 'triggered' | 'decide' | 'watching' | 'closed';

export interface RiskBoardItem {
  risk: Risk;
  bucket: RiskBucket;
  reading: SignalReading | null;
}

export interface RiskBoard {
  items: RiskBoardItem[];
  /** pacotes da WBS, para "ajustar o plano" */
  packages: Array<{ id: string; name: string }>;
  weeklyHours: number | null;
}

/** Regras puras de onde o risco entra no quadro */
export function bucketOf(
  risk: Pick<Risk, 'status' | 'response' | 'reviewAt'>,
  reading: SignalReading | null,
  now: Date,
): RiskBucket {
  if (risk.status === 'resolvido') return 'closed';
  if (risk.status === 'aceito') {
    // aceito volta para a mesa quando chega a data de revisão
    if (risk.reviewAt && new Date(risk.reviewAt) <= now) return 'decide';
    return 'closed';
  }
  if (reading?.state === 'triggered' || reading?.state === 'ask') return 'triggered';
  return risk.response ? 'watching' : 'decide';
}

@Injectable()
export class RiskResponseService {
  constructor(
    @InjectModel(Risk.name) private readonly riskModel: Model<RiskDocument>,
    private readonly projects: ProjectRepository,
    @InjectModel('WBSNode') private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectWave.name) private readonly waveModel: Model<ProjectWaveDocument>,
    @InjectModel(ProjectProgress.name)
    private readonly progressModel: Model<ProjectProgressDocument>,
    private readonly tasksService: TasksRecurringService,
    private readonly riskProjectService: RiskProjectService,
  ) {}

  /** Riscos com a leitura atual do sinal de cada um */
  async board(projectId: string, now = new Date()): Promise<RiskBoard> {
    if (!Types.ObjectId.isValid(projectId)) throw new NotFoundException('Projeto não encontrado');
    const pid = new Types.ObjectId(projectId);
    const [risks, progress, waves, nodes, project] = await Promise.all([
      this.riskModel.find({ projectId: pid }).sort({ createdAt: -1 }).lean(),
      this.progressModel.find({ projectId: pid }).lean(),
      this.waveModel.find({ projectId: pid }).sort({ waveNumber: 1 }).lean(),
      this.wbsNodeModel.find({ projectId: String(projectId) }).lean(),
      this.projects.findById(projectId),
    ]);

    const wave = currentWaveOf(waves);
    const currentWave = wave
      ? {
          waveNumber: wave.waveNumber,
          delayDays: Math.max(0, Math.floor((now.getTime() - new Date(wave.endDate).getTime()) / DAY)),
        }
      : null;
    const entries = progress.map((e) => ({
      date: new Date(e.date),
      hours: Number(e.completedHours) || 0,
    }));

    const items: RiskBoardItem[] = (risks as unknown as Array<Risk & { createdAt?: Date }>).map(
      (risk) => {
        const monitored =
          !risk.response || MONITORED.includes(risk.response)
            ? risk.signal && (risk.response || risk.signal.metric !== 'manual')
            : false;
        const reading = monitored
          ? evaluateSignal(normalizeSignal(risk.signal), {
              now,
              progress: entries,
              currentWave,
              createdAt: risk.createdAt ? new Date(risk.createdAt) : now,
              lastCheckAt: risk.lastCheckAt,
              triggeredAt: risk.triggeredAt,
              handledAt: risk.handledAt,
            })
          : null;
        return { risk, reading, bucket: bucketOf(risk, reading, now) };
      },
    );

    const packages = wbsPackages(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
        id: asText(n._id),
        name: asText(n.name),
        parentId: asText(n.parentId) || null,
        estimatedHours: Number(n.estimatedHours) || 0,
      })),
    ).map((p) => ({ id: p.id, name: p.name }));

    const weekly = Number(
      (project as { smartObjective?: { weeklyHours?: number } } | null)?.smartObjective?.weeklyHours,
    );
    return { items, packages, weeklyHours: weekly > 0 ? weekly : null };
  }

  /** Grava a resposta do usuário e executa o que ela pede (tarefa única ou hábito) */
  async respond(projectId: string, riskId: string, dto: RespondRiskDto): Promise<Risk | null> {
    const risk = await this.find(projectId, riskId);
    const now = new Date();
    const signal: RiskSignal = normalizeSignal(dto.signal ?? risk.signal);
    const update: Record<string, unknown> = { response: dto.response };

    if (dto.response === 'accept') {
      update.status = 'aceito';
      update.reviewAt = new Date(now.getTime() + (dto.reviewWeeks ?? DEFAULT_REVIEW_WEEKS) * 7 * DAY);
    } else {
      update.status = 'mitigando';
      update.signal = signal;
      update.reviewAt = null;
      update.triggeredAt = null;
      update.handledAt = null;
      update.lastCheckAt = now;
    }

    if (dto.response === 'once' && !risk.taskId) {
      const { taskId } = await this.riskProjectService.createMitigationTask(projectId, {
        description: risk.description,
        trigger: risk.trigger,
        mitigationPlan: risk.mitigationPlan,
      });
      update.taskId = taskId;
    }
    if (dto.response === 'habit' && !risk.habitTaskId) {
      update.habitTaskId = await this.createHabit(projectId, risk, dto.frequency ?? 'weekly');
    }

    return this.riskModel
      .findByIdAndUpdate(String(riskId), { $set: update }, { returnDocument: 'after' })
      .exec();
  }

  /**
   * "Isso aconteceu?" (sim → dispara; não → adia a próxima pergunta) ou "já tratei" (`happened`
   * false num sinal disparado: o sinal descansa pelo período dele).
   */
  async check(projectId: string, riskId: string, happened: boolean): Promise<Risk | null> {
    await this.find(projectId, riskId);
    const now = new Date();
    const update = happened
      ? { triggeredAt: now, status: 'mitigando' as const }
      : { triggeredAt: null, lastCheckAt: now, handledAt: now };
    return this.riskModel
      .findByIdAndUpdate(String(riskId), { $set: update }, { returnDocument: 'after' })
      .exec();
  }

  private async find(projectId: string, riskId: string): Promise<Risk> {
    if (!Types.ObjectId.isValid(riskId)) throw new BadRequestException('ID de risco inválido');
    const risk = await this.riskModel.findById(String(riskId)).exec();
    if (!risk || String(risk.projectId) !== String(projectId)) {
      throw new NotFoundException('Risco não encontrado');
    }
    return risk;
  }

  private async createHabit(
    projectId: string,
    risk: Risk,
    frequency: 'daily' | 'weekly',
  ): Promise<string> {
    const task = await this.tasksService.createRecurringMicroTask({
      name: mitigationTaskName(risk.mitigationPlan || '', risk.description),
      description: `Hábito para prevenir o risco: ${risk.description}`,
      project: projectId,
      pomodorosPlanned: 1,
      priority: 2,
      microTaskType: 'habit',
      // sem IA: o hábito nasce sem checklist
      autoGenerateChecklist: false,
      recurringRule: { frequency, interval: 1 },
    });
    return String(task._id);
  }
}
