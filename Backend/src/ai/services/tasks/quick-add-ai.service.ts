import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../core/gemini-executor.service';
import { buildQuickAddPrompt } from '../../prompts/tasks/quick-add.prompts';
import { generateValidated } from '../../guardrails/validated-generation';

export interface QuickAddProjectRef {
  id: string;
  name: string;
}

export interface QuickAddAiRequest {
  text: string;
  today: string;
  projects: QuickAddProjectRef[];
  userId: string;
}

export interface QuickAddDraft {
  name: string;
  deadline: string | null;
  priority: number | null;
  difficulty: number | null;
  pomodorosPlanned: number | null;
  project: string | null;
  checklist: string[];
}

export type QuickAddUnavailableReason = 'daily-limit' | 'credits' | 'rate-limit' | 'ai-error';

export type QuickAddAiResult =
  | {
      available: true;
      draft: QuickAddDraft;
      confidence: 'high' | 'medium' | 'low';
      reasons: string[];
      cached: boolean;
    }
  | { available: false; reason: QuickAddUnavailableReason };

const WEEKDAYS = [
  'domingo',
  'segunda-feira',
  'terça-feira',
  'quarta-feira',
  'quinta-feira',
  'sexta-feira',
  'sábado',
];
const MAX_NAME = 120;
const MAX_CHECKLIST = 5;
const MAX_CHECKLIST_ITEM = 80;
const MAX_REASONS = 3;
const MAX_REASON = 120;
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX = 200;

const normalize = (value: unknown) =>
  (typeof value === 'string' ? value : '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

const isValidDay = (value: unknown): value is string => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

const intInRange = (value: unknown, min: number, max: number): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
};

/**
 * Trata a resposta da IA como dado não confiável: só os campos conhecidos, nos formatos e faixas esperados.
 * Prazo em dia passado, projeto fora da lista enviada e números fora da faixa viram `null`.
 */
export function sanitizeQuickAddDraft(
  raw: unknown,
  context: { text: string; today: string; projects: QuickAddProjectRef[] },
): { draft: QuickAddDraft; confidence: 'high' | 'medium' | 'low'; reasons: string[] } {
  const obj =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};

  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, MAX_NAME) : '';

  const deadline = isValidDay(obj.deadline) && obj.deadline >= context.today ? obj.deadline : null;

  // projeto: pelo id; se a IA devolver o nome, procura pelo nome (sem acento e caixa)
  let project: string | null = null;
  if (typeof obj.project === 'string' && obj.project.trim()) {
    const wanted = obj.project.trim();
    const byId = context.projects.find((p) => p.id === wanted);
    const byName = context.projects.find((p) => normalize(p.name) === normalize(wanted));
    project = (byId ?? byName)?.id ?? null;
  }

  const checklist = (Array.isArray(obj.checklist) ? obj.checklist : [])
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, MAX_CHECKLIST_ITEM))
    .filter(Boolean)
    .slice(0, MAX_CHECKLIST);

  const confidence = obj.confidence === 'high' || obj.confidence === 'low' ? obj.confidence : 'medium';

  const reasons = (Array.isArray(obj.reasons) ? obj.reasons : [])
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim().slice(0, MAX_REASON))
    .filter(Boolean)
    .slice(0, MAX_REASONS);

  return {
    draft: {
      name: name || context.text.trim().slice(0, MAX_NAME),
      deadline,
      priority: intInRange(obj.priority, 1, 4),
      difficulty: intInRange(obj.difficulty, 1, 4),
      pomodorosPlanned: intInRange(obj.pomodorosPlanned, 1, 12),
      project,
      checklist,
    },
    confidence,
    reasons,
  };
}

/** Erro de crédito (HTTP 402) ou de limite de uso, pelo que o executor do Gemini devolve. */
export function classifyAiFailure(error: unknown): Exclude<QuickAddUnavailableReason, 'daily-limit'> {
  const e = error as { status?: number; code?: string | number; message?: string } | undefined;
  const text = `${e?.status ?? ''} ${e?.code ?? ''} ${e?.message ?? ''}`;
  if (/\b402\b|payment required|billing|insufficient/i.test(text)) return 'credits';
  if (
    e?.code === 'RATE_LIMIT' ||
    e?.code === 'DAILY_BUDGET' ||
    /\b429\b|rate limit|quota|resource.?exhausted/i.test(text)
  )
    return 'rate-limit';
  return 'ai-error';
}

@Injectable()
export class QuickAddAiService {
  private readonly logger = new Logger(QuickAddAiService.name);
  private readonly cache = new Map<
    string,
    { value: QuickAddAiResult & { available: true }; exp: number }
  >();
  private readonly usage = new Map<string, { day: string; count: number }>();

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  /** O relógio do cache, num método para os testes poderem adiantá-lo (não é parâmetro: o Nest o injetaria). */
  protected now(): number {
    return Date.now();
  }

  private cacheKey(req: QuickAddAiRequest): string {
    const projects = req.projects.map((p) => `${p.id}:${normalize(p.name)}`).join(',');
    return `${req.userId}|${req.today}|${normalize(req.text)}|${projects}`;
  }

  /** Chamadas já feitas hoje por esse usuário (o dia é o do cliente: vira de dia à meia-noite dele). */
  usedToday(userId: string, today: string): number {
    const entry = this.usage.get(userId);
    return entry && entry.day === today ? entry.count : 0;
  }

  /**
   * Interpreta a frase com a IA. Nunca lança: se a IA não pode ser usada (limite diário, crédito, limite de uso ou
   * erro), devolve `available: false` com o motivo, e o cliente segue com as regras locais. O cache e a contagem
   * diária evitam gastar crédito à toa; um erro de crédito (402) não é repetido nem contornado.
   */
  async parse(req: QuickAddAiRequest, maxPerDay: number): Promise<QuickAddAiResult> {
    const key = this.cacheKey(req);
    const hit = this.cache.get(key);
    if (hit && hit.exp > this.now()) return { ...hit.value, cached: true };

    if (maxPerDay <= 0 || this.usedToday(req.userId, req.today) >= maxPerDay) {
      return { available: false, reason: 'daily-limit' };
    }

    const entry = this.usage.get(req.userId);
    this.usage.set(req.userId, {
      day: req.today,
      count: (entry && entry.day === req.today ? entry.count : 0) + 1,
    });

    const weekday = WEEKDAYS[new Date(`${req.today}T12:00:00Z`).getUTCDay()] ?? '';
    const prompt = buildQuickAddPrompt({
      text: req.text,
      today: req.today,
      weekday,
      projects: req.projects,
    });

    try {
      // formato errado ganha uma nova tentativa; se falhar de novo, o cliente segue com as regras locais
      const parsed = await generateValidated(this.geminiExecutor, 'tasks.quick-add', prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: 400,
        temperature: 0.1,
      });
      const clean = sanitizeQuickAddDraft(parsed, {
        text: req.text,
        today: req.today,
        projects: req.projects,
      });
      const value = { available: true as const, ...clean, cached: false };

      if (this.cache.size >= CACHE_MAX) this.cache.delete(this.cache.keys().next().value as string);
      this.cache.set(key, { value, exp: this.now() + CACHE_TTL_MS });
      return value;
    } catch (error) {
      const reason = classifyAiFailure(error);
      this.logger.warn(`Quick Add sem IA (${reason}): ${(error as Error)?.message ?? error}`);
      return { available: false, reason };
    }
  }
}
