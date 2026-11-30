import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { ProjectDocument } from '../../schemas/project.schema';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import { WBSNodeDocument } from '../../schemas/wbs-node.schema';
import { asText, wbsPackages } from '../../../tasks/services/traceability/utils/rtm-scope.util';
import { LogStudySessionDto } from '../../dto/study-session.dto';
import { ProjectStatsService } from './project-stats.service';

/** Quantas sessões recentes a tela mostra */
const RECENT_SESSIONS = 8;
/** Folga de fuso: "hoje" no navegador pode ser até um dia à frente do servidor */
const FUTURE_TOLERANCE_MS = 36 * 60 * 60 * 1000;

export interface StudySession {
  id: string;
  date: string;
  hours: number;
  packageId: string | null;
  packageName: string | null;
  note: string | null;
}

export interface StudySessionOverview {
  sessions: StudySession[];
  packages: Array<{ id: string; name: string }>;
}

/** "Registrar sessão": estudo feito fora das tarefas, que conta no ritmo e (com pacote) no feito */
@Injectable()
export class StudySessionService {
  constructor(
    @InjectModel('Project') private readonly projectModel: Model<ProjectDocument>,
    @InjectModel('WBSNode') private readonly wbsNodeModel: Model<WBSNodeDocument>,
    @InjectModel(ProjectProgress.name) private readonly progressModel: Model<ProjectProgressDocument>,
    private readonly projectStatsService: ProjectStatsService,
  ) {}

  async list(projectId: string): Promise<StudySessionOverview> {
    await this.assertProject(projectId);
    const [packages, entries] = await Promise.all([
      this.fetchPackages(projectId),
      this.progressModel
        .find({ projectId: new Types.ObjectId(projectId), source: 'manual' })
        .sort({ date: -1, createdAt: -1 })
        .limit(RECENT_SESSIONS)
        .lean(),
    ]);
    const names = new Map(packages.map((p) => [p.id, p.name]));
    return {
      packages,
      sessions: entries.map((e) => ({
        id: asText(e._id),
        date: new Date(e.date).toISOString(),
        hours: Number(e.completedHours) || 0,
        packageId: e.wbsNodeId || null,
        packageName: (e.wbsNodeId && names.get(e.wbsNodeId)) || null,
        note: e.note || null,
      })),
    };
  }

  async log(
    projectId: string,
    dto: LogStudySessionDto,
    now = new Date(),
  ): Promise<StudySessionOverview> {
    await this.assertProject(projectId);

    // meio-dia UTC mantém o dia escolhido em qualquer fuso; nunca depois de agora, senão a sessão
    // de hoje ficaria fora do ritmo até a hora chegar
    let date = dto.date ? new Date(`${dto.date}T12:00:00.000Z`) : now;
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Data inválida');
    if (date.getTime() - now.getTime() > FUTURE_TOLERANCE_MS) {
      throw new BadRequestException('A data da sessão não pode ser no futuro.');
    }
    if (date > now) date = now;

    if (dto.packageId) {
      const packages = await this.fetchPackages(projectId);
      if (!packages.some((p) => p.id === dto.packageId)) {
        throw new BadRequestException('Esse pacote não faz parte da WBS do projeto.');
      }
    }

    const note = dto.note?.trim();
    await this.progressModel.create({
      projectId: new Types.ObjectId(projectId),
      date,
      completedHours: dto.hours,
      plannedValue: dto.hours,
      source: 'manual',
      ...(dto.packageId ? { wbsNodeId: dto.packageId } : {}),
      ...(note ? { note } : {}),
    });
    await this.projectStatsService.incrementHoursWorked(projectId, dto.hours);
    return this.list(projectId);
  }

  /** Apaga um registro manual (os de tarefas e pomodoros não são apagáveis aqui) */
  async remove(projectId: string, entryId: string): Promise<StudySessionOverview> {
    await this.assertProject(projectId);
    if (!Types.ObjectId.isValid(entryId)) throw new NotFoundException('Sessão não encontrada');
    const entry = await this.progressModel.findOneAndDelete({
      _id: new Types.ObjectId(entryId),
      projectId: new Types.ObjectId(projectId),
      source: 'manual',
    });
    if (!entry) throw new NotFoundException('Sessão não encontrada');
    await this.projectStatsService.incrementHoursWorked(projectId, -(entry.completedHours || 0));
    return this.list(projectId);
  }

  private async assertProject(projectId: string): Promise<void> {
    const exists =
      Types.ObjectId.isValid(projectId) && (await this.projectModel.exists({ _id: projectId }));
    if (!exists) throw new NotFoundException('Projeto não encontrado');
  }

  private async fetchPackages(projectId: string): Promise<Array<{ id: string; name: string }>> {
    const nodes = await this.wbsNodeModel.find({ projectId: String(projectId) }).lean();
    return wbsPackages(
      (nodes as unknown as Array<Record<string, unknown>>).map((n) => ({
        id: asText(n._id),
        name: asText(n.name),
        parentId: asText(n.parentId) || null,
        estimatedHours: Number(n.estimatedHours) || 0,
      })),
    ).map((p) => ({ id: p.id, name: p.name }));
  }
}
