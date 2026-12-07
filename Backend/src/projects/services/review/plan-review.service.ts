import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { GeminiExecutorService } from '../../../ai/services/core/gemini-executor.service';
import { generateValidated } from '../../../ai/guardrails/validated-generation';
import { buildPlanReviewPrompt } from '../../../ai/prompts';
import { TaskRepository } from '../../../tasks/repositories/task.repository';
import { DecidePlanReviewDto } from '../../dto/project-result.dto';
import { ProjectRepository } from '../../repositories/project.repository';
import { ProjectProgress, ProjectProgressDocument } from '../../schemas/project-progress.schema';
import {
  PlanDiff,
  ProjectPlanReview,
  ProjectPlanReviewDocument,
} from '../../schemas/project-plan-review.schema';
import { PaceService } from '../strategy/pace.service';
import { estimateTaskHours, packageSessions } from '../strategy/utils/pace.util';
import { WBSService } from '../wbs/core/wbs.service';
import { ProjectMaterialsService } from '../materials/project-materials.service';
import { calibrationNote, sanitizeEstimate } from './calibration.util';
import { MethodResearchService } from './method-research.service';
import { ProjectResultsService } from './project-results.service';
import { applyDiffs, diffFingerprint, reviewPackages, sanitizeDiffs } from './plan-review.util';

/** Revisões por projeto por dia: cada uma é uma chamada de IA. */
/** O gemma-4-31b-it devolveu resposta vazia nesta revisão; o flash-lite segue o JSON de forma estável e custa pouco. */
export const PLAN_REVIEW_MODEL = 'gemini-2.5-flash-lite';
export const MAX_REVIEWS_PER_DAY = 3;
const RESULTS_IN_REVIEW = 5;
const REJECTED_MEMORY = 30;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Revisão do plano: compara a WBS com o que foi feito e com os resultados que o usuário informou, e propõe mudanças.
 * Nada é aplicado sem o aceite do usuário (`decide`); o que ele recusa não volta na revisão seguinte.
 */
@Injectable()
export class PlanReviewService {
  private readonly logger = new Logger(PlanReviewService.name);

  constructor(
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly wbs: WBSService,
    private readonly pace: PaceService,
    private readonly results: ProjectResultsService,
    private readonly materials: ProjectMaterialsService,
    private readonly executor: GeminiExecutorService,
    private readonly research: MethodResearchService,
    @InjectModel(ProjectProgress.name) private readonly progressModel: Model<ProjectProgressDocument>,
    @InjectModel(ProjectPlanReview.name) private readonly reviews: Model<ProjectPlanReviewDocument>,
  ) {}

  /** A revisão mais recente que ainda tem mudança pendente (a tela retoma de onde parou). */
  async latestPending(projectId: string) {
    const last = await this.reviews
      .findOne({ projectId: new Types.ObjectId(projectId) })
      .sort({ createdAt: -1 })
      .lean();
    return last && last.diffs.some((d) => d.decision === 'pending') ? last : null;
  }

  /** Pesquisa o melhor método (ou reaproveita a dos últimos 30 dias) e propõe mudanças no plano; não aplica. */
  async researchMethod(projectId: string, now = new Date()) {
    const found = await this.research.research(projectId, { now });
    return this.propose(projectId, now, { text: found.method, sources: found.sources });
  }

  async propose(
    projectId: string,
    now = new Date(),
    research?: { text: string; sources: { title: string; url: string }[] },
  ) {
    const project = await this.projects.findById(projectId);
    if (!project) throw new NotFoundException('Project not found');
    const pid = new Types.ObjectId(projectId);

    const startOfDay = new Date(`${isoDay(now)}T00:00:00.000Z`);
    if (
      !research &&
      (await this.reviews.countDocuments({
        projectId: pid,
        kind: { $ne: 'method' },
        createdAt: { $gte: startOfDay },
      })) >= MAX_REVIEWS_PER_DAY
    ) {
      throw new HttpException(
        `Limite de ${MAX_REVIEWS_PER_DAY} revisões por dia neste projeto. Tente amanhã.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const tree = await this.wbs.getWBS(projectId);
    const [taskRows, progress] = await Promise.all([
      this.tasks.find({ projectId }),
      this.progressModel.find({ projectId: pid }).lean(),
    ]);
    const done = new Map<string, number>();
    const add = (id: string, hours: number) => done.set(id, (done.get(id) ?? 0) + Math.max(0, hours));
    for (const t of taskRows) {
      if (t.isConcluded && t.parentWbsNodeId) add(String(t.parentWbsNodeId), estimateTaskHours(t));
    }
    for (const s of packageSessions(progress)) add(s.packageId, s.hours);

    const packages = reviewPackages(tree, done);
    if (packages.length === 0) {
      throw new BadRequestException('Gere a WBS do projeto antes de revisar o plano.');
    }

    const [recentResults, examTopics, previous] = await Promise.all([
      this.results.list(projectId, RESULTS_IN_REVIEW),
      this.materials.examTopics(projectId),
      this.reviews.find({ projectId: pid }).sort({ createdAt: -1 }).limit(5).lean(),
    ]);
    const rejectedDiffs = previous.flatMap((r) => r.diffs).filter((d) => d.decision === 'rejected');
    const rejectedKeys = new Set(rejectedDiffs.map((d) => diffFingerprint(d)));

    // se o usuário calibrou o plano (pesquisa de quanto tempo executores reais levam), a revisão parte dessa faixa
    const calibrated = sanitizeEstimate(
      (await this.research.latest(projectId, 'calibration', now))?.estimate,
    );
    const calibration = calibrated
      ? calibrationNote(
          packages.reduce((sum, p) => sum + p.hours, 0),
          calibrated,
        )
      : undefined;

    const prompt = buildPlanReviewPrompt({
      projectName: project.name,
      objective: project.smartObjective?.summary || project.description || '',
      pace: await this.paceText(projectId),
      packages,
      results: recentResults.map((r) => ({
        date: isoDay(new Date(r.date)),
        kind: r.kind,
        title: r.title,
        scorePct: r.scorePct,
        weakTopics: (r.topics ?? [])
          .filter((t) => t.scorePct < 60)
          .map((t) => `${t.name} ${t.scorePct}%`),
        ...(r.note ? { note: r.note } : {}),
      })),
      examTopics: examTopics.slice(0, 15),
      rejected: rejectedDiffs.slice(0, REJECTED_MEMORY).map((d) => `${d.action}: ${d.reason}`),
      ...(research ? { research: research.text } : {}),
      ...(calibration ? { calibration } : {}),
    });
    this.logger.log(
      `[plan-review] projeto ${projectId}: ${packages.length} pacote(s), ${recentResults.length} resultado(s), ` +
        `${examTopics.length} tópico(s) de prova, ${rejectedKeys.size} recusa(s) lembrada(s)`,
    );

    const output = await generateValidated(this.executor, 'projects.plan-review', prompt, {
      model: PLAN_REVIEW_MODEL,
      responseMimeType: 'application/json',
      maxOutputTokens: 2000,
      temperature: 0.2,
    });
    const diffs = sanitizeDiffs(output.diffs, packages, rejectedKeys);
    return this.reviews.create({
      projectId: pid,
      summary: output.summary ?? '',
      diffs,
      ...(research ? { kind: 'method' as const, method: research.text, sources: research.sources } : {}),
    });
  }

  /** Aplica o que o usuário aceitou (conferido de novo contra o plano atual) e guarda as recusas. */
  async decide(projectId: string, reviewId: string, dto: DecidePlanReviewDto) {
    const review = await this.reviews.findOne({
      _id: new Types.ObjectId(reviewId),
      projectId: new Types.ObjectId(projectId),
    });
    if (!review) throw new NotFoundException('Revisão não encontrada');

    const accepted = new Set(dto.accepted);
    const rejected = new Set(dto.rejected);
    const chosen = review.diffs.filter((d) => d.decision === 'pending' && accepted.has(d.id));

    let applied: string[] = [];
    let skipped: string[] = [];
    if (chosen.length) {
      const tree = await this.wbs.getWBS(projectId);
      const result = applyDiffs(tree, chosen);
      applied = result.applied;
      skipped = result.skipped;
      if (applied.length) await this.wbs.saveWBS(projectId, result.tree);
    }

    review.diffs = review.diffs.map((d: PlanDiff) => {
      if (d.decision !== 'pending') return d;
      if (applied.includes(d.id)) return { ...d, decision: 'accepted' as const };
      if (skipped.includes(d.id)) return { ...d, decision: 'skipped' as const };
      if (rejected.has(d.id)) return { ...d, decision: 'rejected' as const };
      return d;
    });
    review.markModified('diffs');
    await review.save();
    return { applied, skipped, review: review.toObject() };
  }

  private async paceText(projectId: string): Promise<string> {
    try {
      const { forecast: f } = await this.pace.getOverview(projectId);
      return (
        `situação ${f.status}; prazo ${f.deadline ?? 'não definido'}; ${f.doneHours}h feitas de ${f.totalHours}h; ` +
        `ritmo real ${f.weeklyActual ?? 'sem dados'}h/semana; necessário ${f.requiredWeekly ?? 'sem prazo'}h/semana`
      );
    } catch {
      return 'sem dados de ritmo';
    }
  }
}
