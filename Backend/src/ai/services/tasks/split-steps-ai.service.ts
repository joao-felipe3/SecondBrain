import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import {
  buildSplitStepsPrompt,
  type SplitStepsPromptParams,
} from '../../prompts/tasks/split-steps.prompts';
import { generateValidated } from '../../guardrails/validated-generation';
import { classifyAiFailure } from '../core/ai-failure.util';

export type SplitStepsUnavailableReason = 'daily-limit' | 'credits' | 'rate-limit' | 'ai-error';

export type SplitStepsResult =
  { available: true; steps: string[] } | { available: false; reason: SplitStepsUnavailableReason };

/** Pedidos por dia e por usuário (os créditos são finitos). */
export const SPLIT_STEPS_MAX_PER_DAY = 30;
const MAX_STEPS = 6;
const MAX_STEP_LENGTH = 120;

/** A resposta da IA é dado não confiável: só textos curtos, sem repetidos nem os que a pessoa já tinha. */
export function sanitizeSteps(raw: unknown, existing: string[] = []): string[] {
  const seen = new Set(existing.map((s) => s.trim().toLowerCase()));
  const out: string[] = [];
  for (const entry of Array.isArray(raw) ? raw : []) {
    const text = typeof entry === 'string' ? entry.replace(/^[-*\d.)\s]+/, '').trim() : '';
    const key = text.toLowerCase();
    if (!text || seen.has(key)) continue;
    seen.add(key);
    out.push(text.slice(0, MAX_STEP_LENGTH));
    if (out.length >= MAX_STEPS) break;
  }
  return out;
}

@Injectable()
export class SplitStepsAiService {
  private readonly logger = new Logger(SplitStepsAiService.name);
  private readonly usage = new Map<string, { day: string; count: number }>();

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  usedToday(userId: string, today: string): number {
    const entry = this.usage.get(userId);
    return entry && entry.day === today ? entry.count : 0;
  }

  /**
   * Sugere micro-passos com o contexto da tarefa. Nunca lança: limite diário, crédito (402) ou erro devolvem
   * `available: false` com o motivo, e a pessoa escreve os passos à mão. Erro de crédito não é repetido nem contornado.
   */
  async suggest(
    userId: string,
    today: string,
    params: SplitStepsPromptParams,
  ): Promise<SplitStepsResult> {
    if (this.usedToday(userId, today) >= SPLIT_STEPS_MAX_PER_DAY) {
      return { available: false, reason: 'daily-limit' };
    }
    const entry = this.usage.get(userId);
    this.usage.set(userId, {
      day: today,
      count: (entry && entry.day === today ? entry.count : 0) + 1,
    });

    try {
      const parsed = await generateValidated(
        this.geminiExecutor,
        'tasks.split-steps',
        buildSplitStepsPrompt(params),
        { responseMimeType: 'application/json', maxOutputTokens: 600, temperature: 0.4 },
      );
      const steps = sanitizeSteps(parsed, params.existingSteps);
      return steps.length ? { available: true, steps } : { available: false, reason: 'ai-error' };
    } catch (error) {
      const reason = classifyAiFailure(error);
      this.logger.warn(`Micro-passos sem IA (${reason}): ${(error as Error)?.message ?? error}`);
      return { available: false, reason };
    }
  }
}
