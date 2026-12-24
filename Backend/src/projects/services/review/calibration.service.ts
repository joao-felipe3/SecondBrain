import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GeminiExecutorService } from '../../../ai/services/core/gemini-executor.service';
import { generateValidated } from '../../../ai/guardrails/validated-generation';
import { buildCalibrationEstimatePrompt } from '../../../ai/prompts';
import { ProjectRepository } from '../../repositories/project.repository';
import { ProjectPlanReview, ProjectPlanReviewDocument } from '../../schemas/project-plan-review.schema';
import { WBSService } from '../wbs/core/wbs.service';
import { readCalibration, sanitizeEstimate } from './calibration.util';
import { MethodResearchService } from './method-research.service';
import { PLAN_REVIEW_MODEL } from './plan-review.service';
import { reviewPackages } from './plan-review.util';

/**
 * Calibração PERT por dados reais (Fallacy Guard): pesquisa quanto tempo executores reais levam para uma meta parecida,
 * extrai a faixa otimista, provável e pessimista e compara com as horas que o plano soma. Não muda o plano: a revisão
 * do plano usa a calibração para propor ajustes que o usuário aceita ou recusa.
 */
@Injectable()
export class CalibrationService {
  private readonly logger = new Logger(CalibrationService.name);

  constructor(
    private readonly projects: ProjectRepository,
    private readonly wbs: WBSService,
    private readonly research: MethodResearchService,
    private readonly executor: GeminiExecutorService,
    @InjectModel(ProjectPlanReview.name) private readonly reviews: Model<ProjectPlanReviewDocument>,
  ) {}

  /**
   * `plannedHours` e `objective` permitem calibrar um plano que ainda não foi salvo (o rascunho do agente); sem eles, vale
   * a WBS e o objetivo gravados no projeto.
   */
  async calibrate(projectId: string, options: { plannedHours?: number; objective?: string } = {}) {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Project not found');

    const plannedHours =
      options.plannedHours ??
      reviewPackages(await this.wbs.getWBS(projectId), new Map()).reduce((sum, p) => sum + p.hours, 0);
    if (plannedHours <= 0) throw new BadRequestException('Gere a WBS do projeto antes de calibrar.');

    const found = await this.research.research(projectId, {
      kind: 'calibration',
      ...(options.objective ? { objective: options.objective } : {}),
    });
    const doc = await this.reviews
      .findOne({ projectId: new Types.ObjectId(projectId), kind: 'calibration', method: { $ne: '' } })
      .sort({ createdAt: -1 });

    // a faixa extraída fica guardada junto da pesquisa: no cache de 30 dias não há nova chamada de IA
    let estimate = sanitizeEstimate(doc?.estimate);
    if (!estimate) {
      const output = await generateValidated(
        this.executor,
        'projects.calibration-estimate',
        buildCalibrationEstimatePrompt({
          projectName: project.name,
          objective: options.objective || project.smartObjective?.summary || project.description || '',
          research: found.method,
        }),
        {
          model: PLAN_REVIEW_MODEL,
          responseMimeType: 'application/json',
          maxOutputTokens: 600,
          temperature: 0,
        },
      );
      estimate = sanitizeEstimate(output);
      if (!estimate) {
        throw new BadRequestException(
          'A pesquisa não trouxe horas comparáveis para este objetivo. Leia o texto e ajuste o plano por conta própria.',
        );
      }
      if (doc) await this.reviews.updateOne({ _id: doc._id }, { $set: { estimate } });
    }

    const reading = readCalibration(plannedHours, estimate);
    this.logger.log(
      `[calibration] projeto ${projectId}: plano ${plannedHours}h, faixa ${estimate.optimisticHours}-${estimate.pessimisticHours}h, ${reading.verdict}`,
    );
    return { ...found, estimate, plannedHours, ...reading };
  }
}
