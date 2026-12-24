import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { envNumber, envString, isTestEnv } from '../../../config/env';
import { AiBudgetService } from './ai-budget.service';
import { costOf } from './ai-pricing';
import { currentCallBudget } from './call-budget';

export const DEFAULT_DEEP_RESEARCH_MODEL = 'deep-research-preview-04-2026';
const DEFAULT_MAX_PER_DAY = 2;
const POLL_MS = 10_000;
/** Limite do próprio Google para uma pesquisa. */
const MAX_MINUTES = 60;
/** Consultas seguidas sem resposta antes de desistir por agora (a pesquisa continua no Google). */
const MAX_POLL_MISSES = 6;
const MAX_SOURCES = 50;

/** Uma pesquisa em andamento no Google. Guardada no banco, sobrevive a um reinício do servidor. */
export interface DeepResearchTask {
  id: string;
  model: string;
  startedAt: Date;
}

export interface DeepResearchResult {
  text: string;
  /** `mentions`: quantas vezes o relatório cita a página */
  sources: { title: string; url: string; mentions: number }[];
  model: string;
}

export interface DeepResearchStatus {
  available: boolean;
  model: string | null;
  /** Reserva por pesquisa, em dólares: o topo da faixa que o Google divulga */
  estimatedUsd: number;
  remainingUsd: number;
  reason?: string;
}

/** A pesquisa não pode começar agora; nada foi gasto. */
export class DeepResearchUnavailableError extends Error {}
/** A pesquisa terminou sem resultado: não adianta consultar de novo. */
export class DeepResearchFailedError extends Error {}

/** O que se lê da resposta da Interactions API. */
interface Interaction {
  id: string;
  status: string;
  output_text?: string;
  steps?: Array<{ type: string; content?: unknown }>;
  usage?: {
    total_input_tokens?: number;
    total_cached_tokens?: number;
    total_tool_use_tokens?: number;
    total_output_tokens?: number;
    total_thought_tokens?: number;
    grounding_tool_count?: Array<{ type?: string; count?: number }>;
  };
}

interface InteractionsClient {
  create(params: { agent: string; input: string; background: true; store: true }): Promise<Interaction>;
  get(id: string): Promise<Interaction>;
}

const usd = (value: number) => `US$ ${value.toFixed(2).replace('.', ',')}`;
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** A lista que o Google põe no fim do relatório: "1. [site.com](endereço de redirecionamento)". */
const SOURCE_LIST = /\n[#*\s]*(?:Sources|Fontes|Referências)\s*:?[*\s]*\n(?=\s*1\.\s+\[)/i;
const LIST_ITEM = /^\s*(\d+)\.\s+\[([^\]]+)\]\((\S+)\)/gm;
const CITE_MARK = /\s*\[cite:\s*([\d,\s]+)\]/gi;
const MAX_NAMES_PER_CITE = 3;

/**
 * O relatório inteiro e as páginas citadas nele, das mais citadas para as menos. O texto vem em pedaços, com imagens
 * no meio, e o `output_text` do SDK só traz o último. A lista de links do fim sai do texto (são milhares de letras de
 * redirecionamento) e cada marca "[cite: 5]" vira o nome do site.
 */
export function readReport(interaction: Interaction): Pick<DeepResearchResult, 'text' | 'sources'> {
  const cited = new Map<string, { title: string; mentions: number }>();
  const outputs: string[] = [];
  for (const step of interaction.steps ?? []) {
    if (step.type !== 'model_output' || !Array.isArray(step.content)) continue;
    let output = '';
    for (const part of step.content as Array<{
      type?: string;
      text?: string;
      annotations?: Array<{ type?: string; url?: string; title?: string }>;
    }>) {
      if (part.type !== 'text') continue;
      output += part.text ?? '';
      for (const note of part.annotations ?? []) {
        if (note.type !== 'url_citation' || !note.url) continue;
        const known = cited.get(note.url);
        if (known) known.mentions++;
        else cited.set(note.url, { title: note.title ?? '', mentions: 1 });
      }
    }
    outputs.push(output);
  }
  const full = outputs.join('\n\n').trim() || (interaction.output_text ?? '');

  const listAt = full.search(SOURCE_LIST);
  const siteByNumber = new Map<number, string>();
  const siteByUrl = new Map<string, string>();
  if (listAt >= 0) {
    for (const [, number, site, url] of full.slice(listAt).matchAll(LIST_ITEM)) {
      siteByNumber.set(Number(number), site);
      siteByUrl.set(url, site);
    }
  }
  const text = (listAt >= 0 ? full.slice(0, listAt) : full)
    .replace(CITE_MARK, (_, numbers: string) => {
      const sites = new Set(numbers.split(',').map((n) => siteByNumber.get(Number(n))));
      const names = [...sites].filter(Boolean).slice(0, MAX_NAMES_PER_CITE);
      return names.length ? ` (${names.join(', ')})` : '';
    })
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const sources = [...cited]
    .map(([url, { title, mentions }]) => ({ title: title || siteByUrl.get(url) || url, url, mentions }))
    .sort((a, b) => b.mentions - a.mentions)
    .slice(0, MAX_SOURCES);
  return { text, sources };
}

/**
 * Pesquisa profunda pelo modelo de deep research do Google. Ele só atende pela Interactions API, em segundo plano:
 * começa, é consultado de tempos em tempos e leva de minutos a uma hora. Custa dólares, não centavos, e por isso só
 * começa se couber no teto diário de gasto; o valor reservado entra na conta no início e é acertado no fim.
 */
@Injectable()
export class DeepResearchService {
  private readonly logger = new Logger(DeepResearchService.name);
  private callsDay = '';
  private callsUsed = 0;

  constructor(
    private readonly config: ConfigService,
    private readonly spend: AiBudgetService,
  ) {}

  /** `GEMINI_DEEP_RESEARCH_MODEL=off` desliga; sem a variável, vale o modelo padrão. */
  private model(): string | null {
    const raw =
      this.config.get<string>('GEMINI_DEEP_RESEARCH_MODEL') || envString('GEMINI_DEEP_RESEARCH_MODEL');
    const name = String(raw ?? '').trim();
    if (!name) return DEFAULT_DEEP_RESEARCH_MODEL;
    return ['off', 'none', 'false', '0'].includes(name.toLowerCase()) ? null : name;
  }

  private estimateFor(model: string): number {
    return /max/i.test(model) ? 7 : 3;
  }

  private callsLeft(): number {
    const today = new Date().toISOString().slice(0, 10);
    if (this.callsDay !== today) {
      this.callsDay = today;
      this.callsUsed = 0;
    }
    const limit = envNumber('GEMINI_DEEP_RESEARCH_MAX_CALLS_PER_DAY');
    return (limit && limit > 0 ? Math.floor(limit) : DEFAULT_MAX_PER_DAY) - this.callsUsed;
  }

  /** Dá para começar agora? Só confere: não chama a IA nem reserva nada. */
  async status(): Promise<DeepResearchStatus> {
    const model = this.model();
    const estimatedUsd = this.estimateFor(model ?? '');
    const remainingUsd = await this.spend.remainingUsd();
    const reason = !model
      ? 'A Pesquisa Profunda está desligada nas configurações do servidor.'
      : this.callsLeft() <= 0
        ? 'O limite de pesquisas profundas de hoje já foi usado.'
        : remainingUsd < estimatedUsd
          ? `A Pesquisa Profunda reserva ${usd(estimatedUsd)} e o teto de gasto com IA de hoje só tem ${usd(remainingUsd)}. Para usar, aumente AI_DAILY_BUDGET_USD no servidor.`
          : undefined;
    return { available: !reason, model, estimatedUsd, remainingUsd, ...(reason ? { reason } : {}) };
  }

  /** Começa a pesquisa e devolve logo o identificador dela, para quem chamou guardar antes de esperar. */
  async start(prompt: string): Promise<DeepResearchTask> {
    const status = await this.status();
    if (!status.available || !status.model) throw new DeepResearchUnavailableError(status.reason);
    currentCallBudget()?.chargeSearch();
    const { model, estimatedUsd } = status;
    const client = await this.client();
    const charge = await this.spend.reserve({ model, estimatedUsd });
    let created: Interaction;
    try {
      created = await client.create({ agent: model, input: prompt, background: true, store: true });
    } catch (error) {
      charge.release();
      throw error;
    }
    this.callsUsed++;
    // a conta começa pela reserva: se o servidor cair no meio, o gasto já está anotado
    await charge.settle({ model, estimatedUsd });
    this.logger.log(`[deep-research] ${model} começou (${created.id})`);
    return { id: created.id, model, startedAt: new Date() };
  }

  /** Espera a pesquisa terminar. Serve também para retomar uma que começou antes de o servidor reiniciar. */
  async wait(task: DeepResearchTask, pollMs = POLL_MS): Promise<DeepResearchResult> {
    const client = await this.client();
    const startedAt = new Date(task.startedAt);
    let misses = 0;
    for (;;) {
      let current: Interaction | null = null;
      try {
        current = await client.get(task.id);
        misses = 0;
      } catch (error) {
        const status = Number((error as { status?: number })?.status);
        if (status === 404)
          throw new DeepResearchFailedError('O Google não tem mais o resultado desta pesquisa.');
        if (++misses >= MAX_POLL_MISSES) {
          throw new Error(
            `Sem resposta do Google sobre a pesquisa profunda (${messageOf(error)}). Ela continua lá: rode o agente de novo para buscar o resultado, sem pagar outra.`,
          );
        }
      }
      if (current && !['in_progress', 'queued'].includes(current.status)) {
        await this.settle(task, startedAt, current);
        const report = readReport(current);
        if (current.status === 'completed' && report.text) return { ...report, model: task.model };
        throw new DeepResearchFailedError(
          `A pesquisa profunda terminou sem resultado (${current.status}).`,
        );
      }
      if (Date.now() - startedAt.getTime() > MAX_MINUTES * 60_000)
        throw new DeepResearchFailedError(`A pesquisa profunda passou de ${MAX_MINUTES} minutos.`);
      await new Promise((resolve) => setTimeout(resolve, pollMs));
    }
  }

  /** Troca a reserva pelo gasto real, quando a resposta diz quanto foi. */
  private async settle(task: DeepResearchTask, startedAt: Date, done: Interaction): Promise<void> {
    const usage = done.usage;
    if (!usage) return;
    // o que o Google reaproveita entre as leituras custa um décimo do preço
    const input = (usage.total_input_tokens ?? 0) - 0.9 * (usage.total_cached_tokens ?? 0);
    const actual = costOf({
      model: task.model,
      inputTokens: Math.max(0, input) + (usage.total_tool_use_tokens ?? 0),
      outputTokens: (usage.total_output_tokens ?? 0) + (usage.total_thought_tokens ?? 0),
      searches: (usage.grounding_tool_count ?? []).reduce((sum, tool) => sum + (tool.count ?? 0), 0),
    });
    this.logger.log(`[deep-research] ${task.id}: ${done.status}, ~${usd(actual)}`);
    await this.spend.correct(startedAt, actual - this.estimateFor(task.model));
  }

  /** Separado para os testes trocarem: em teste, nunca sai uma chamada de verdade. */
  protected async client(): Promise<InteractionsClient> {
    if (isTestEnv()) throw new Error('Gemini desabilitado em ambiente de teste');
    const apiKey =
      this.config.get<string>('GEMINI_API_KEY') ||
      this.config.get<string>('GOOGLE_API_KEY') ||
      envString('GEMINI_API_KEY') ||
      envString('GOOGLE_API_KEY');
    const { GoogleGenAI } = await import('@google/genai');
    const { interactions } = new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
    return {
      create: (params) => interactions.create(params),
      get: (id) => interactions.get(id),
    };
  }
}
