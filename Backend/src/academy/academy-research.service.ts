import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { sanitizeAiText } from '../ai/guardrails/sanitize-output';
import { buildPrompt } from '../ai/registry/prompt-registry';
import {
  DeepResearchService,
  type DeepResearchStatus,
  type DeepResearchTask,
} from '../ai/services/core/deep-research.service';
import { GeminiExecutorService } from '../ai/services/core/gemini-executor.service';
import type { AddStudyResourceDto } from './academy.dto';
import { sanitizeContextForAi } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';
import {
  classifyResourceKind,
  normalizeSafeUrl,
  type StudyDeepResearchData,
  type StudyResourceData,
} from './academy-study.rules';

export interface CurateModuleResult {
  track: StudyTrackResponse;
  addedCount: number;
  guideNote: string;
  model: string;
}

@Injectable()
export class AcademyResearchService {
  private readonly logger = new Logger(AcademyResearchService.name);
  private readonly activePolls = new Set<string>();

  constructor(
    private readonly academy: AcademyService,
    private readonly executor: GeminiExecutorService,
    private readonly deepResearch: DeepResearchService,
  ) {}

  getDeepResearchStatus(): Promise<DeepResearchStatus> {
    return this.deepResearch.status();
  }

  private assertWebAllowed(track: StudyTrackResponse): void {
    if (!track.privacy.allowAi) {
      throw new BadRequestException(
        'A IA está desligada nesta trilha. Ative "Usar IA nesta trilha" em Tutor e privacidade.',
      );
    }
    if (!track.privacy.allowWebResearch) {
      throw new BadRequestException(
        'A pesquisa na web está desligada nesta trilha. Ative "Permitir pesquisa na web" em Tutor e privacidade.',
      );
    }
  }

  async addManualResource(
    userId: string,
    trackId: string,
    moduleId: string,
    dto: AddStudyResourceDto,
  ): Promise<StudyTrackResponse> {
    const safeUrl = normalizeSafeUrl(dto.url);
    if (!safeUrl) {
      throw new BadRequestException(
        'URL inválida. Informe um endereço começando com http:// ou https://.',
      );
    }
    const kind = dto.kind ?? classifyResourceKind(safeUrl, dto.title);
    const { track } = await this.academy.addResourcesToModule(userId, trackId, moduleId, [
      {
        title: dto.title.trim(),
        url: safeUrl,
        kind,
        note: dto.note?.trim() ?? '',
        source: 'manual',
      },
    ]);
    return track;
  }

  removeResource(
    userId: string,
    trackId: string,
    moduleId: string,
    resourceId: string,
  ): Promise<StudyTrackResponse> {
    return this.academy.removeResourceFromModule(userId, trackId, moduleId, resourceId);
  }

  /**
   * Nível 1 (padrão econômico): curadoria rápida com Google Search Grounding para o módulo escolhido.
   * Apenas URLs reais retornadas pelo grounding são persistidas (sem links inventados).
   */
  async curateModuleResources(
    userId: string,
    trackId: string,
    moduleId: string,
  ): Promise<CurateModuleResult> {
    const track = await this.academy.getById(userId, trackId);
    this.assertWebAllowed(track);

    const mod = track.modules.find((item) => item.id === moduleId);
    if (!mod) throw new NotFoundException('Módulo não encontrado na trilha.');

    const prompt = buildPrompt('academy.curate', {
      topic: track.topic,
      goal: track.goal,
      moduleTitle: mod.title,
      moduleSummary: mod.summary,
      complexity: track.tutor.complexity,
    });

    let found: Awaited<ReturnType<GeminiExecutorService['searchGrounded']>>;
    try {
      found = await this.executor.searchGrounded(prompt, {
        promptId: 'academy.curate',
        maxOutputTokens: 2048,
      });
    } catch (error) {
      this.logger.warn(`[academy] Busca da curadoria falhou na trilha ${trackId}: ${String(error)}`);
      throw new ServiceUnavailableException(
        'A busca não respondeu agora. Tente de novo em instantes ou adicione o link à mão.',
      );
    }
    const guideNote = sanitizeAiText(found.text).trim();

    const incoming: Omit<StudyResourceData, 'id' | 'addedAt'>[] = [];
    for (const source of found.sources.slice(0, 8)) {
      const safeUrl = normalizeSafeUrl(source.url);
      if (!safeUrl) continue;
      const cleanTitle = sanitizeAiText(source.title || safeUrl).trim() || safeUrl;
      incoming.push({
        title: cleanTitle.slice(0, 160),
        url: safeUrl,
        kind: classifyResourceKind(safeUrl, cleanTitle),
        note: 'Curadoria automática verificada via busca web.',
        source: 'curation',
      });
    }

    const { track: updated, addedCount } = await this.academy.addResourcesToModule(
      userId,
      trackId,
      moduleId,
      incoming,
    );

    return {
      track: updated,
      addedCount,
      guideNote:
        guideNote ||
        (addedCount > 0
          ? `Adicionamos ${addedCount} fonte(s) verificada(s) para o módulo "${mod.title}".`
          : 'A busca não trouxe links novos além dos já salvos neste módulo.'),
      model: found.model,
    };
  }

  /**
   * Nível 2 (sob demanda explícita): inicia Pesquisa Profunda em segundo plano via DeepResearchService.
   * Se já houver uma pesquisa em andamento, apenas retoma o acompanhamento sem cobrar novamente.
   */
  async startDeepResearch(userId: string, trackId: string): Promise<StudyTrackResponse> {
    const track = await this.academy.getById(userId, trackId);
    this.assertWebAllowed(track);

    const existing = track.deepResearch;
    if (existing?.status === 'running' && existing.taskId && existing.model && existing.startedAt) {
      this.pollInBackground(userId, trackId, {
        id: existing.taskId,
        model: existing.model,
        startedAt: new Date(existing.startedAt),
      });
      return track;
    }

    const safeCtx = sanitizeContextForAi({
      topic: track.topic,
      goal: track.goal,
      currentBackground: track.currentBackground,
      weeklyHours: track.weeklyHours,
      tutor: track.tutor,
      privacy: track.privacy,
      completedModuleTitles: [],
    });

    const prompt = buildPrompt('academy.deep-research', {
      topic: safeCtx.topic,
      goal: safeCtx.goal,
      background: safeCtx.background,
      complexity: safeCtx.complexity,
      moduleTitles: track.modules.map((mod) => mod.title).slice(0, 12),
    });

    const task = await this.deepResearch.start(prompt);
    const runningState: StudyDeepResearchData = {
      status: 'running',
      taskId: task.id,
      model: task.model,
      startedAt: task.startedAt,
      completedAt: null,
      report: existing?.report ?? '',
      sources: existing?.sources ?? [],
      error: null,
    };

    const updated = await this.academy.saveDeepResearchState(userId, trackId, runningState);
    this.pollInBackground(userId, trackId, task);
    return updated;
  }

  async resumeDeepResearch(userId: string, trackId: string): Promise<StudyTrackResponse> {
    const track = await this.academy.getById(userId, trackId);
    const current = track.deepResearch;
    if (!current || current.status !== 'running' || !current.taskId || !current.model) {
      return track;
    }
    this.pollInBackground(userId, trackId, {
      id: current.taskId,
      model: current.model,
      startedAt: current.startedAt ? new Date(current.startedAt) : new Date(),
    });
    return track;
  }

  private pollInBackground(userId: string, trackId: string, task: DeepResearchTask): void {
    if (this.activePolls.has(trackId)) return;
    this.activePolls.add(trackId);

    void this.deepResearch
      .wait(task)
      .then(async (result) => {
        const cleanReport = sanitizeAiText(result.text).trim();
        const safeSources = result.sources
          .map((src) => {
            const safeUrl = normalizeSafeUrl(src.url);
            if (!safeUrl) return null;
            return {
              title: (sanitizeAiText(src.title || safeUrl).trim() || safeUrl).slice(0, 180),
              url: safeUrl,
              mentions: Math.max(1, Math.round(src.mentions || 1)),
            };
          })
          .filter((item): item is { title: string; url: string; mentions: number } => item !== null)
          .slice(0, 30);

        await this.academy.saveDeepResearchState(userId, trackId, {
          status: 'completed',
          taskId: task.id,
          model: result.model,
          startedAt: task.startedAt,
          completedAt: new Date(),
          report: cleanReport,
          sources: safeSources,
          error: null,
        });
      })
      .catch(async (error: unknown) => {
        const message =
          error instanceof Error ? error.message : 'A Pesquisa Profunda não pôde ser concluída.';
        this.logger.warn(`[academy] Deep Research falhou na trilha ${trackId}: ${message}`);
        try {
          await this.academy.saveDeepResearchState(userId, trackId, {
            status: 'failed',
            taskId: task.id,
            model: task.model,
            startedAt: task.startedAt,
            completedAt: new Date(),
            report: '',
            sources: [],
            error: message.slice(0, 400),
          });
        } catch (saveErr) {
          this.logger.warn(
            `[academy] Não foi possível salvar falha da pesquisa na trilha ${trackId}: ${saveErr instanceof Error ? saveErr.message : ''}`,
          );
        }
      })
      .finally(() => {
        this.activePolls.delete(trackId);
      });
  }
}
