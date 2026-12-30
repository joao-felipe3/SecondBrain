import { Injectable, Logger } from '@nestjs/common';
import { generateValidated } from '../ai/guardrails/validated-generation';
import { buildPrompt } from '../ai/registry/prompt-registry';
import { GeminiService } from '../ai/services/core/gemini.service';
import { buildFallbackPlan, sanitizeContextForAi, type StudyPlanDraft } from './academy.rules';
import { AcademyService, type StudyTrackResponse } from './academy.service';

export interface PlanStudyTrackResult {
  track: StudyTrackResponse;
  usedAi: boolean;
  fallbackReason?: string;
}

@Injectable()
export class AcademyPlannerService {
  private readonly logger = new Logger(AcademyPlannerService.name);

  constructor(
    private readonly academy: AcademyService,
    private readonly gemini: GeminiService,
  ) {}

  /**
   * Mapeia pré-requisitos (com aquecimento) e gera o roadmap da trilha.
   * Respeita as chaves de privacidade (Item 15) e cai no plano B determinístico local se a IA não puder rodar.
   */
  async planTrack(
    userId: string,
    trackId: string,
    preserveCompleted = true,
  ): Promise<PlanStudyTrackResult> {
    const current = await this.academy.getById(userId, trackId);

    if (!current.privacy.allowAi) {
      return this.applyFallback(
        userId,
        trackId,
        current,
        preserveCompleted,
        'IA desligada nas configurações de privacidade desta trilha.',
      );
    }

    const completedModuleTitles = current.modules
      .filter((mod) => mod.status === 'completed')
      .map((mod) => mod.title);

    const safeContext = sanitizeContextForAi({
      topic: current.topic,
      goal: current.goal,
      currentBackground: current.currentBackground,
      weeklyHours: current.weeklyHours,
      tutor: current.tutor,
      privacy: current.privacy,
      completedModuleTitles,
    });

    try {
      const prompt = buildPrompt('academy.roadmap', safeContext);
      const output = await generateValidated(this.gemini, 'academy.roadmap', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 2200,
        temperature: 0.4,
      });

      const draft: StudyPlanDraft = {
        prerequisites: output.prerequisites.map((pre) => ({
          topic: pre.topic,
          reason: pre.reason,
          needsWarmup: pre.needsWarmup,
          warmupTitle: pre.warmupTitle,
          warmupMinutes: pre.warmupMinutes,
        })),
        modules: output.modules.map((mod) => ({
          title: mod.title,
          summary: mod.summary,
          kind: mod.kind,
          estimatedMinutes: mod.estimatedMinutes,
          objectives: mod.objectives,
        })),
      };

      const track = await this.academy.applyGeneratedPlan(
        userId,
        trackId,
        draft,
        'ai',
        preserveCompleted,
      );
      return { track, usedAi: true };
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'IA indisponível no momento.';
      this.logger.warn(`[academy] Fallback local no roadmap da trilha ${trackId}: ${reason}`);
      return this.applyFallback(
        userId,
        trackId,
        current,
        preserveCompleted,
        'Roadmap montado pelo planejador local (IA indisponível ou fora do teto diário).',
      );
    }
  }

  private async applyFallback(
    userId: string,
    trackId: string,
    current: StudyTrackResponse,
    preserveCompleted: boolean,
    fallbackReason: string,
  ): Promise<PlanStudyTrackResult> {
    const draft = buildFallbackPlan({
      topic: current.topic,
      goal: current.goal,
      currentBackground: current.currentBackground,
      complexity: current.tutor.complexity,
      weeklyHours: current.weeklyHours,
    });
    const track = await this.academy.applyGeneratedPlan(
      userId,
      trackId,
      draft,
      'rule',
      preserveCompleted,
    );
    return { track, usedAi: false, fallbackReason };
  }
}
