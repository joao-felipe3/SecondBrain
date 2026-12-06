import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import { buildDayPlanExplainPrompt } from '../../prompts/tasks/day-plan-explain.prompts';
import { extractJsonObject } from '../../../projects/services/wbs/utils/json-parser.util';
import { classifyAiFailure } from './quick-add-ai.service';

export interface ExplainTask {
  id: string;
  name: string;
  reasons: string[];
}

export interface ExplainRequest {
  userId: string;
  /** Dia local do cliente (AAAA-MM-DD). */
  today: string;
  capacityPomodoros: number;
  tasks: ExplainTask[];
}

export type ExplainUnavailableReason =
  'daily-limit' | 'credits' | 'rate-limit' | 'ai-error' | 'no-tasks';

export type ExplainResult =
  | {
      available: true;
      summary: string;
      items: Array<{ id: string; why: string }>;
      cached: boolean;
    }
  | { available: false; reason: ExplainUnavailableReason };

/** Explicações pedidas por dia e por usuário (os créditos são finitos). */
export const EXPLAIN_MAX_PER_DAY = 10;
const MAX_TASKS = 5;
const MAX_SUMMARY = 300;
const MAX_WHY = 160;
const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const CACHE_MAX = 100;
const WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];

/** A resposta da IA é dado não confiável: só ids do plano, textos curtos, na ordem do plano. */
export function sanitizeExplanation(
  raw: unknown,
  tasks: ExplainTask[],
): { summary: string; items: Array<{ id: string; why: string }> } {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const summary = typeof obj.summary === 'string' ? obj.summary.trim().slice(0, MAX_SUMMARY) : '';
  const byId = new Map<string, string>();
  for (const entry of Array.isArray(obj.items) ? obj.items : []) {
    const item = entry as { id?: unknown; why?: unknown };
    const id = typeof item?.id === 'string' ? item.id.trim() : '';
    const why = typeof item?.why === 'string' ? item.why.trim().slice(0, MAX_WHY) : '';
    if (id && why && !byId.has(id)) byId.set(id, why);
  }
  return {
    summary,
    items: tasks.filter((t) => byId.has(t.id)).map((t) => ({ id: t.id, why: byId.get(t.id)! })),
  };
}

@Injectable()
export class DayPlanExplainAiService {
  private readonly logger = new Logger(DayPlanExplainAiService.name);
  private readonly cache = new Map<
    string,
    { value: ExplainResult & { available: true }; exp: number }
  >();
  private readonly usage = new Map<string, { day: string; count: number }>();

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  /** O relógio do cache, num método para os testes poderem adiantá-lo. */
  protected now(): number {
    return Date.now();
  }

  usedToday(userId: string, today: string): number {
    const entry = this.usage.get(userId);
    return entry && entry.day === today ? entry.count : 0;
  }

  private cacheKey(req: ExplainRequest, tasks: ExplainTask[]): string {
    return `${req.userId}|${req.today}|${req.capacityPomodoros}|${tasks
      .map((t) => `${t.id}:${t.reasons.join(',')}`)
      .join('|')}`;
  }

  /**
   * Explica o plano com a IA, sob demanda. Nunca lança: sem tarefas, limite diário, crédito (402) ou erro devolvem
   * `available: false` com o motivo, e o plano continua valendo. Um erro de crédito não é repetido nem contornado.
   */
  async explain(req: ExplainRequest, aiEnabled: boolean): Promise<ExplainResult> {
    const tasks = req.tasks.slice(0, MAX_TASKS);
    if (!tasks.length) return { available: false, reason: 'no-tasks' };

    const key = this.cacheKey(req, tasks);
    const hit = this.cache.get(key);
    if (hit && hit.exp > this.now()) return { ...hit.value, cached: true };

    if (!aiEnabled || this.usedToday(req.userId, req.today) >= EXPLAIN_MAX_PER_DAY) {
      return { available: false, reason: 'daily-limit' };
    }
    const entry = this.usage.get(req.userId);
    this.usage.set(req.userId, {
      day: req.today,
      count: (entry && entry.day === req.today ? entry.count : 0) + 1,
    });

    const prompt = buildDayPlanExplainPrompt({
      today: req.today,
      weekday: WEEKDAYS[new Date(`${req.today}T12:00:00Z`).getUTCDay()] ?? '',
      capacityPomodoros: req.capacityPomodoros,
      tasks,
    });

    try {
      // o saneamento próprio já descarta o que não serve; aqui não há nova tentativa, só o id do registro
      const response = await this.geminiExecutor.generateContent(prompt, {
        promptId: 'tasks.day-plan-explain',
        responseMimeType: 'application/json',
        maxOutputTokens: 600,
        temperature: 0.2,
      });
      const clean = sanitizeExplanation(extractJsonObject<Record<string, unknown>>(response), tasks);
      if (!clean.summary && !clean.items.length) return { available: false, reason: 'ai-error' };

      const value = { available: true as const, ...clean, cached: false };
      if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string);
      this.cache.set(key, { value, exp: this.now() + CACHE_TTL_MS });
      return value;
    } catch (error) {
      const reason = classifyAiFailure(error);
      this.logger.warn(`Plano do dia sem IA (${reason}): ${(error as Error)?.message ?? error}`);
      return { available: false, reason };
    }
  }
}
