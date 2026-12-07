import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { CreateProjectResultDto } from '../../dto/project-result.dto';
import { ProjectResult, ProjectResultDocument } from '../../schemas/project-result.schema';

/** Folga de fuso: "hoje" no navegador pode ser até um dia à frente do servidor */
const FUTURE_TOLERANCE_MS = 36 * 60 * 60 * 1000;
const MAX_RESULTS_PER_PROJECT = 200;

/** Resultados que o usuário informa (nota de simulado, prova) e que a revisão do plano lê como evidência. */
@Injectable()
export class ProjectResultsService {
  constructor(@InjectModel(ProjectResult.name) private readonly results: Model<ProjectResultDocument>) {}

  list(projectId: string, limit = 20) {
    return this.results
      .find({ projectId: new Types.ObjectId(projectId) })
      .sort({ date: -1, createdAt: -1 })
      .limit(limit)
      .lean();
  }

  async add(projectId: string, dto: CreateProjectResultDto, now = new Date()) {
    const pid = new Types.ObjectId(projectId);
    if ((await this.results.countDocuments({ projectId: pid })) >= MAX_RESULTS_PER_PROJECT) {
      throw new BadRequestException(`Limite de ${MAX_RESULTS_PER_PROJECT} resultados por projeto.`);
    }
    // meio-dia UTC mantém o dia escolhido em qualquer fuso; nunca depois de agora
    let date = dto.date ? new Date(`${dto.date}T12:00:00.000Z`) : now;
    if (Number.isNaN(date.getTime())) throw new BadRequestException('Data inválida');
    if (date.getTime() - now.getTime() > FUTURE_TOLERANCE_MS) {
      throw new BadRequestException('A data do resultado não pode ser no futuro.');
    }
    if (date > now) date = now;

    return this.results.create({
      projectId: pid,
      date,
      kind: dto.kind,
      title: dto.title.trim(),
      scorePct: dto.scorePct,
      topics: (dto.topics ?? []).map((t) => ({ name: t.name.trim(), scorePct: t.scorePct })),
      ...(dto.note?.trim() ? { note: dto.note.trim() } : {}),
    });
  }

  async remove(projectId: string, resultId: string): Promise<void> {
    const deleted = await this.results.findOneAndDelete({
      _id: new Types.ObjectId(resultId),
      projectId: new Types.ObjectId(projectId),
    });
    if (!deleted) throw new NotFoundException('Resultado não encontrado');
  }
}
