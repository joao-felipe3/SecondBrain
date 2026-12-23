import { Injectable, Logger } from '@nestjs/common';
import { generateValidated } from '../../guardrails/validated-generation';
import {
  buildLinkSuggestPrompt,
  type LinkSuggestPromptParams,
} from '../../prompts/tasks/link-suggest.prompts';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import { classifyAiFailure } from '../core/ai-failure.util';

export type LinkSuggestUnavailableReason = 'daily-limit' | 'credits' | 'rate-limit' | 'ai-error';

export interface LinkPick {
  index: number;
  reason: string;
}

export type LinkSuggestAiResult =
  { available: true; picks: LinkPick[] } | { available: false; reason: LinkSuggestUnavailableReason };

/** Pedidos por dia e por usuário (os créditos são finitos). */
export const LINK_SUGGEST_MAX_PER_DAY = 20;
const MAX_PICKS = 3;

/** Só números da lista enviada, sem repetir. */
export function sanitizePicks(raw: LinkPick[], candidates: number): LinkPick[] {
  const seen = new Set<number>();
  return raw
    .filter(({ index }) => {
      if (index < 0 || index >= candidates || seen.has(index)) return false;
      seen.add(index);
      return true;
    })
    .slice(0, MAX_PICKS);
}

@Injectable()
export class LinkSuggestAiService {
  private readonly logger = new Logger(LinkSuggestAiService.name);
  private readonly usage = new Map<string, { day: string; count: number }>();

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  /** Nunca lança: sem IA, devolve o motivo e a pessoa vincula à mão. */
  async suggest(
    userId: string,
    today: string,
    params: LinkSuggestPromptParams,
  ): Promise<LinkSuggestAiResult> {
    const entry = this.usage.get(userId);
    const used = entry?.day === today ? entry.count : 0;
    if (used >= LINK_SUGGEST_MAX_PER_DAY) return { available: false, reason: 'daily-limit' };
    this.usage.set(userId, { day: today, count: used + 1 });

    try {
      const parsed = await generateValidated(
        this.geminiExecutor,
        'tasks.link-suggest',
        buildLinkSuggestPrompt(params),
        { responseMimeType: 'application/json', maxOutputTokens: 400, temperature: 0.2 },
      );
      return { available: true, picks: sanitizePicks(parsed, params.candidates.length) };
    } catch (error) {
      const reason = classifyAiFailure(error);
      this.logger.warn(`Vínculos sem IA (${reason}): ${(error as Error)?.message ?? error}`);
      return { available: false, reason };
    }
  }
}
