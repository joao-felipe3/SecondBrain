import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenerativeAI, HarmBlockThreshold, HarmCategory } from '@google/generative-ai';
import { envString, isTestEnv } from '../../../config/env';
import { AiRateLimitError } from '../../../shared/errors';
import { getPrompt, isPromptId, promptTag } from '../../registry/prompt-registry';
import { estimateTokens } from '../../context/context-window';
import type { GenerateOptions } from '../../guardrails/validated-generation';
import { AiBudgetService } from './ai-budget.service';
import { currentCallBudget } from './call-budget';

interface ResponseWithParts {
  text: () => string;
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[];
}

/** Contagem de tokens que os dois SDKs do Gemini devolvem. */
interface TokenUsage {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  thoughtsTokenCount?: number;
  toolUsePromptTokenCount?: number;
  totalTokenCount?: number;
}

/** O raciocínio é cobrado como saída, e o SDK antigo só o mostra na diferença para o total. */
function billedTokens(usage: TokenUsage | undefined, estimate: { input: number; output: number }) {
  if (!usage) return { inputTokens: estimate.input, outputTokens: estimate.output };
  const inputTokens = (usage.promptTokenCount ?? 0) + (usage.toolUsePromptTokenCount ?? 0);
  const listed = (usage.candidatesTokenCount ?? 0) + (usage.thoughtsTokenCount ?? 0);
  return { inputTokens, outputTokens: Math.max(listed, (usage.totalTokenCount ?? 0) - inputTokens) };
}

/** Pesquisas que uma pergunta costuma disparar, para reservar o gasto antes. */
const EXPECTED_SEARCHES = 3;

const MAX_GROUNDED_WEB_SOURCES = 12;

/** Extrai apenas URLs distintas fornecidas pelo grounding, sem aceitar links escritos no texto do modelo. */
export function collectGroundingSources(
  chunks: Array<{ web?: { uri?: string; title?: string } }>,
): { title: string; url: string }[] {
  const seen = new Set<string>();
  const sources: { title: string; url: string }[] = [];
  for (const chunk of chunks) {
    const url = chunk.web?.uri;
    if (!url || seen.has(url)) continue;
    seen.add(url);
    sources.push({ title: chunk.web?.title || url, url });
    if (sources.length >= MAX_GROUNDED_WEB_SOURCES) break;
  }
  return sources;
}

/**
 * Texto da resposta SEM o raciocínio do modelo. Modelos que "pensam" (ex.: Gemma 4) devolvem uma
 * parte marcada `thought: true` antes da resposta, e o `response.text()` do SDK junta as duas: o
 * raciocínio (em inglês, com rascunhos) vazava nas sugestões e poluía os JSONs.
 */
export function visibleResponseText(response: ResponseWithParts): string {
  const parts = response.candidates?.[0]?.content?.parts ?? [];
  if (parts.some((part) => part.thought === true)) {
    return parts
      .filter((part) => part.thought !== true && typeof part.text === 'string')
      .map((part) => part.text)
      .join('');
  }
  return response.text();
}

@Injectable()
export class GeminiExecutorService {
  private readonly logger = new Logger('GeminiExecutor');
  private readonly genAI: GoogleGenerativeAI;
  private readonly apiKey: string;
  private readonly model: string;
  private readonly fallbackModel?: string;
  private readonly strongModel?: string;
  private readonly strongModelMaxCallsPerDay: number;
  private strongModelCallsDay = '';
  private strongModelCallsUsed = 0;
  private warnedStrongBudget = false;
  private readonly deepResearchModel?: string;
  private readonly deepResearchMaxCallsPerDay: number;
  private deepResearchCallsDay = '';
  private deepResearchCallsUsed = 0;
  private warnedDeepResearchBudget = false;
  private readonly embeddingModel?: string;
  private readonly jsonModeForced: boolean | null;
  private embeddingDisabled = false;
  private warnedEmbedding = false;
  private warnedJsonMode = false;

  constructor(
    private readonly configService: ConfigService,
    private readonly spend: AiBudgetService,
  ) {
    const apiKey =
      this.configService.get<string>('GEMINI_API_KEY') ||
      this.configService.get<string>('GOOGLE_API_KEY') ||
      envString('GEMINI_API_KEY') ||
      envString('GOOGLE_API_KEY');

    if (!apiKey) {
      throw new Error('GEMINI_API_KEY or GOOGLE_API_KEY não está definida no .env');
    }

    this.apiKey = apiKey;
    this.genAI = new GoogleGenerativeAI(apiKey);

    // Modelo padrão: gratuito. Se ele falhar, o fallback é usado imediatamente.
    this.model =
      this.configService.get<string>('GEMINI_MODEL') || envString('GEMINI_MODEL') || 'gemma-4-31b-it';

    // Fallback imediato: o mais barato entre os modelos Gemini.
    const fallbackRaw =
      this.configService.get<string>('GEMINI_FALLBACK_MODEL') ||
      envString('GEMINI_FALLBACK_MODEL') ||
      'gemini-2.5-flash-lite';
    const fallbackNormalized = String(fallbackRaw).trim();
    this.fallbackModel = fallbackNormalized || undefined;

    // Modelo forte: usado apenas quando uma chamada pede explicitamente por ele.
    const strongRaw =
      this.configService.get<string>('GEMINI_STRONG_MODEL') || envString('GEMINI_STRONG_MODEL');
    const strongNormalized = String(strongRaw ?? '').trim();
    this.strongModel = strongNormalized || undefined;

    const strongLimitRaw =
      this.configService.get<string>('GEMINI_STRONG_MODEL_MAX_CALLS_PER_DAY') ||
      envString('GEMINI_STRONG_MODEL_MAX_CALLS_PER_DAY');
    const parsedLimit = Number(strongLimitRaw);
    this.strongModelMaxCallsPerDay =
      Number.isFinite(parsedLimit) && parsedLimit > 0 ? Math.floor(parsedLimit) : 3;

    const deepRaw =
      this.configService.get<string>('GEMINI_DEEP_RESEARCH_MODEL') ||
      envString('GEMINI_DEEP_RESEARCH_MODEL');
    const deepNormalized = String(deepRaw ?? '').trim();
    this.deepResearchModel = deepNormalized || undefined;

    const deepLimitRaw =
      this.configService.get<string>('GEMINI_DEEP_RESEARCH_MAX_CALLS_PER_DAY') ||
      envString('GEMINI_DEEP_RESEARCH_MAX_CALLS_PER_DAY');
    const parsedDeepLimit = Number(deepLimitRaw);
    this.deepResearchMaxCallsPerDay =
      Number.isFinite(parsedDeepLimit) && parsedDeepLimit > 0 ? Math.floor(parsedDeepLimit) : 2;

    const embeddingRaw =
      this.configService.get<string>('GEMINI_EMBEDDING_MODEL') ?? envString('GEMINI_EMBEDDING_MODEL');
    const embeddingNormalized = String(embeddingRaw ?? '').trim();
    const embeddingOffValues = new Set(['0', 'false', 'off', 'none', 'disable', 'disabled']);
    if (!embeddingNormalized || embeddingOffValues.has(embeddingNormalized.toLowerCase())) {
      this.embeddingModel = undefined;
      this.embeddingDisabled = true;
    } else {
      this.embeddingModel = embeddingNormalized;
    }

    const forceJson =
      this.configService.get<string>('GEMINI_JSON_MODE') || envString('GEMINI_JSON_MODE');
    if (forceJson !== undefined && forceJson !== null && String(forceJson).trim() !== '') {
      const normalized = String(forceJson).toLowerCase().trim();
      this.jsonModeForced =
        normalized === '1' || normalized === 'true' || normalized === 'yes' || normalized === 'on';
    } else {
      this.jsonModeForced = null;
    }
  }

  supportsJsonMode(): boolean {
    return this.supportsJsonModeForModel(this.model);
  }

  getModelName(): string {
    return this.model;
  }

  getFallbackModelName(): string | undefined {
    return this.fallbackModel;
  }

  getStrongModelName(): string | undefined {
    return this.strongModel;
  }

  private todayKey(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private resetStrongBudgetIfNeeded(): void {
    const today = this.todayKey();
    if (this.strongModelCallsDay !== today) {
      this.strongModelCallsDay = today;
      this.strongModelCallsUsed = 0;
      this.warnedStrongBudget = false;
    }
  }

  private canUseStrongModel(): boolean {
    if (!this.strongModel) return false;
    this.resetStrongBudgetIfNeeded();
    return this.strongModelCallsUsed < this.strongModelMaxCallsPerDay;
  }

  private pickModel(requestedModel?: string): string {
    if (!requestedModel) return this.model;

    if (this.strongModel && requestedModel === this.strongModel) {
      if (this.canUseStrongModel()) return requestedModel;
      if (!this.warnedStrongBudget) {
        this.warnedStrongBudget = true;
        console.warn(
          `[GeminiService] Strong model budget exhausted for today (${this.strongModelMaxCallsPerDay}/day). Falling back to model="${this.model}".`,
        );
      }
      return this.model;
    }

    return requestedModel;
  }

  /**
   * Modelo da busca na web: o forte, dentro do teto diário. Esgotado o teto, usa o modelo de reserva (que também
   * pesquisa); o modelo padrão não serve porque não tem a ferramenta de busca.
   */
  pickSearchModel(requested?: string): string {
    const wanted = requested ?? this.strongModel ?? this.fallbackModel ?? this.model;
    if (this.strongModel && wanted === this.strongModel && !this.canUseStrongModel()) {
      return this.fallbackModel ?? wanted;
    }
    return wanted;
  }

  private resetDeepResearchBudgetIfNeeded(): void {
    const today = this.todayKey();
    if (this.deepResearchCallsDay !== today) {
      this.deepResearchCallsDay = today;
      this.deepResearchCallsUsed = 0;
      this.warnedDeepResearchBudget = false;
    }
  }

  private canUseDeepResearchModel(): boolean {
    if (!this.deepResearchModel) return false;
    this.resetDeepResearchBudgetIfNeeded();
    return this.deepResearchCallsUsed < this.deepResearchMaxCallsPerDay;
  }

  pickDeepResearchModel(): string {
    if (this.deepResearchModel && this.canUseDeepResearchModel()) {
      return this.deepResearchModel;
    }
    if (this.deepResearchModel && !this.warnedDeepResearchBudget) {
      this.warnedDeepResearchBudget = true;
      this.logger.warn(
        `[GeminiService] Deep research budget exhausted (${this.deepResearchMaxCallsPerDay}/day). Falling back to standard search model.`,
      );
    }
    return this.pickSearchModel();
  }

  private trackModelUsage(modelUsed: string): void {
    if (this.deepResearchModel && modelUsed === this.deepResearchModel) {
      this.resetDeepResearchBudgetIfNeeded();
      this.deepResearchCallsUsed++;
    }
    if (!this.strongModel) return;
    if (modelUsed !== this.strongModel) return;
    this.resetStrongBudgetIfNeeded();
    this.strongModelCallsUsed++;
  }

  private supportsJsonModeForModel(modelName: string): boolean {
    if (this.jsonModeForced !== null) return this.jsonModeForced;
    return String(modelName || '')
      .toLowerCase()
      .startsWith('gemini-');
  }

  private sanitizeForLog(val: string | number | boolean | null | undefined, maxLen = 60): string {
    if (val === null || val === undefined) return '';
    const str = typeof val === 'string' ? val : String(val);
    return str
      .replace(/[\r\n\t]/g, ' ')
      .split('')
      .filter((char) => {
        const code = char.charCodeAt(0);
        return (code >= 32 && code !== 127) || code > 159;
      })
      .join('')
      .trim()
      .slice(0, maxLen);
  }

  private sanitizeModelNameForLog(modelName: string): string {
    if (!modelName) return '';
    return String(modelName)
      .replace(/[\r\n]/g, '')
      .replace(/[^a-zA-Z0-9_.:/-]/g, '')
      .slice(0, 60);
  }

  /**
   * Modelos Gemini 3.x+ "pensam" antes de responder e esse raciocínio conta no maxOutputTokens.
   * Com os limites usados na geração de micro-tarefas (900–3500 tokens) ele consumia o orçamento
   * inteiro e a resposta vinha vazia/truncada. Por padrão usa raciocínio "low"
   * (GEMINI_THINKING_LEVEL=low|medium|high; "off" para não enviar a configuração).
   * Gemma e Gemini 2.x não recebem o campo.
   */
  thinkingConfigFor(modelName: string): { thinkingConfig?: { thinkingLevel: string } } {
    const match = /^gemini-(\d+)/i.exec(String(modelName || '').trim());
    if (!match || Number(match[1]) < 3) return {};
    const raw = String(
      this.configService.get<string>('GEMINI_THINKING_LEVEL') ??
        envString('GEMINI_THINKING_LEVEL') ??
        'low',
    )
      .trim()
      .toLowerCase();
    if (!raw || ['off', 'none', 'default', '0', 'false'].includes(raw)) return {};
    return { thinkingConfig: { thinkingLevel: raw } };
  }

  private shouldUseJsonMode(requested: string | undefined, modelName: string): string | undefined {
    if (!requested) return undefined;
    if (this.supportsJsonModeForModel(modelName)) return requested;
    if (!this.warnedJsonMode) {
      this.warnedJsonMode = true;
      const safeModel = this.sanitizeModelNameForLog(modelName);
      console.warn(
        `[GeminiService] JSON mode desabilitado para model="${safeModel}". A resposta será texto e o sistema fará parse/reparo de JSON quando necessário.`,
      );
    }
    return undefined;
  }

  /**
   * Embedding do texto. `model` troca o modelo só nesta chamada (o wiki usa o próprio padrão); sem ele, o
   * `GEMINI_EMBEDDING_MODEL`, que fica desligado se não estiver definido.
   */
  async generateEmbedding(text: string, model?: string): Promise<number[]> {
    if (!text || !text.trim()) return [];
    if (model) return this.embedWith(model, text);
    if (this.embeddingDisabled || !this.embeddingModel) return [];

    try {
      return await this.embed(this.embeddingModel, text);
    } catch (error: unknown) {
      const errObj = error as { status?: number; code?: number; message?: string };
      const status = errObj.status || errObj.code;
      const message = typeof errObj.message === 'string' ? errObj.message : String(error);
      if (status === 404 || /not found|is not supported for embedContent/i.test(message)) {
        this.embeddingDisabled = true;
        if (!this.warnedEmbedding) {
          this.warnedEmbedding = true;
          const safeEmbeddingModel = this.sanitizeModelNameForLog(this.embeddingModel || '');
          console.warn(
            `[GeminiService] Embeddings desabilitados: model="${safeEmbeddingModel}" não suportado/indisponível. Continuando sem embeddings.`,
          );
        }
        return [];
      }

      const safeMsg = this.sanitizeForLog(errObj.message || message, 120);
      console.warn('Erro ao gerar embedding com Gemini:', safeMsg);
      return [];
    }
  }

  private async embed(model: string, text: string): Promise<number[]> {
    const usage = { model, inputTokens: estimateTokens(text) };
    const charge = await this.spend.reserve(usage);
    try {
      const result = await this.genAI.getGenerativeModel({ model }).embedContent(text);
      await charge.settle(usage);
      return result.embedding.values || [];
    } catch (error) {
      charge.release();
      throw error;
    }
  }

  /** Embedding com um modelo dado. Falha vira lista vazia (quem chama tem a reserva local). */
  private async embedWith(modelName: string, text: string): Promise<number[]> {
    if (isTestEnv()) return [];
    try {
      return await this.embed(modelName, text);
    } catch (error) {
      const message = (error as { message?: string })?.message ?? String(error);
      this.logger.warn(
        `Embedding falhou (${this.sanitizeModelNameForLog(modelName)}): ${this.sanitizeForLog(message, 120)}`,
      );
      return [];
    }
  }

  /**
   * Vetor de um texto para a memória (Fase 16), já normalizado e do tamanho pedido. Diferente de `generateEmbedding`,
   * a falha sobe: a fila tenta de novo mais tarde.
   */
  async embedText(text: string, options: { model: string; dimensions: number }): Promise<number[]> {
    if (isTestEnv()) throw new Error('Gemini desabilitado em ambiente de teste');
    const { model, dimensions } = options;
    const usage = { model, inputTokens: estimateTokens(text) };
    const charge = await this.spend.reserve(usage);
    try {
      const { GoogleGenAI } = await import('@google/genai');
      const client = new GoogleGenAI({
        apiKey: this.apiKey,
        httpOptions: { apiVersion: 'v1beta', timeout: 15_000 },
      });
      const response = await client.models.embedContent({
        model,
        contents: text,
        config: { outputDimensionality: dimensions },
      });
      await charge.settle(usage);
      const values = response.embeddings?.[0]?.values ?? [];
      if (values.length !== dimensions) throw new Error(`Vetor com ${values.length} números`);
      return values;
    } catch (error) {
      charge.release();
      throw error;
    }
  }

  /**
   * Pesquisa profunda opcional (`GEMINI_DEEP_RESEARCH_MODEL`): se não configurado, sem cota
   * ou se o modelo falhar, cai com segurança na busca grounded padrão.
   */
  async searchDeepResearch(
    prompt: string,
    options?: { promptId?: string; maxOutputTokens?: number },
  ): Promise<{ text: string; sources: { title: string; url: string }[]; model: string; deep: boolean }> {
    const selected = this.pickDeepResearchModel();
    const isDeep = Boolean(this.deepResearchModel && selected === this.deepResearchModel);
    if (!isDeep) {
      const res = await this.searchGrounded(prompt, {
        promptId: options?.promptId,
        maxOutputTokens: options?.maxOutputTokens ?? 8192,
      });
      return { ...res, deep: false };
    }
    try {
      const res = await this.searchGrounded(prompt, {
        model: selected,
        promptId: options?.promptId,
        maxOutputTokens: options?.maxOutputTokens ?? 16384,
      });
      return { ...res, deep: true };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.warn(
        `[deep-research] model=${this.sanitizeModelNameForLog(selected)} falhou (${this.sanitizeForLog(message, 120)}); usando busca grounded padrão.`,
      );
      const fallback = await this.searchGrounded(prompt, {
        promptId: options?.promptId,
        maxOutputTokens: 8192,
      });
      return { ...fallback, deep: false };
    }
  }

  /**
   * Uma pergunta com busca na web (grounding do Google), pelo SDK `@google/genai`: só ele tem `googleSearch`. Devolve o
   * texto e as fontes que a própria busca registrou (título e URL), não as que o modelo escreveria. Não passa pelo
   * JSON mode (a busca não combina com ele): quem chama converte o texto depois.
   */
  async searchGrounded(
    prompt: string,
    options?: { model?: string; maxOutputTokens?: number; promptId?: string },
  ): Promise<{ text: string; sources: { title: string; url: string }[]; model: string }> {
    currentCallBudget()?.chargeSearch();
    if (isTestEnv()) throw new Error('Gemini desabilitado em ambiente de teste');
    const model = this.pickSearchModel(options?.model);
    const { GoogleGenAI } = await import('@google/genai');
    // este SDK usa a `v1` por padrão, que não tem os modelos em prévia (404); o outro SDK já usa a `v1beta`
    const client = new GoogleGenAI({
      apiKey: this.apiKey,
      httpOptions: { apiVersion: 'v1beta' },
    });
    const maxOutputTokens = options?.maxOutputTokens ?? 8192;
    const inputTokens = estimateTokens(prompt);
    const charge = await this.spend.reserve({
      model,
      inputTokens,
      outputTokens: maxOutputTokens,
      searches: EXPECTED_SEARCHES,
    });
    const response = await client.models
      .generateContent({
        model,
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }],
          temperature: 0.3,
          // modelos com raciocínio gastam parte disto pensando: com pouco teto a resposta visível vem vazia
          maxOutputTokens,
        },
      })
      .catch((error: unknown) => {
        charge.release();
        throw error;
      });
    const grounding = response.candidates?.[0]?.groundingMetadata;
    await charge.settle({
      model,
      ...billedTokens(response.usageMetadata, { input: inputTokens, output: maxOutputTokens }),
      searches: grounding?.webSearchQueries?.length ?? (grounding ? 1 : 0),
    });
    this.trackModelUsage(model);
    const text = response.text ?? '';
    if (!text.trim()) {
      const candidate = response.candidates?.[0];
      this.logger.warn(
        `[web-search] model=${this.sanitizeModelNameForLog(model)} sem texto: finishReason=${candidate?.finishReason ?? '?'} ` +
          `blockReason=${response.promptFeedback?.blockReason ?? '-'} partes=${candidate?.content?.parts?.length ?? 0}`,
      );
    }
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const sources = collectGroundingSources(chunks);
    this.logger.log(
      `[web-search] model=${this.sanitizeModelNameForLog(model)} fontes=${sources.length}`,
    );
    return { text, sources, model };
  }

  /**
   * Tokens do texto pelo SDK (`countTokens`), para a janela de contexto confirmar a estimativa. Não gasta crédito de
   * geração, mas é uma chamada de rede: em teste, e se falhar, devolve a estimativa por caracteres.
   */
  async countTokens(text: string, modelName?: string): Promise<number> {
    if (isTestEnv()) return estimateTokens(text);
    try {
      const model = this.genAI.getGenerativeModel({ model: modelName ?? this.model });
      const result = await model.countTokens(text);
      return result.totalTokens;
    } catch {
      return estimateTokens(text);
    }
  }

  /**
   * O modelo de uma chamada: o que quem chama pediu; sem pedido, o preferido do prompt no registro (`strong` vira o
   * modelo forte, dentro da cota do dia); sem prompt, o padrão.
   */
  private requestedModelFor(options?: GenerateOptions): string | undefined {
    if (options?.model) return options.model;
    if (options?.promptId && isPromptId(options.promptId)) {
      if (getPrompt(options.promptId).model === 'strong') return this.strongModel;
    }
    return undefined;
  }

  async generateContent(prompt: string, options?: GenerateOptions): Promise<string> {
    // `id@versão` em toda chamada: dá para saber qual versão do prompt gerou cada resultado
    const tag =
      options?.promptId && isPromptId(options.promptId) ? promptTag(options.promptId) : 'sem-registro';
    if (options?.promptId && isPromptId(options.promptId)) {
      const budget = getPrompt(options.promptId).budget.maxPromptTokens;
      const tokens = estimateTokens(prompt);
      if (tokens > budget) {
        this.logger.warn(`[${tag}] prompt com ~${tokens} tokens, acima do orçamento de ${budget}`);
      }
    }

    // dentro de uma execução do agente, cada chamada gasta do orçamento (e para ao passar do teto)
    currentCallBudget()?.chargeCall();

    if (isTestEnv()) {
      throw new Error('Gemini desabilitado em ambiente de teste');
    }

    const inputTokens = estimateTokens(prompt);
    const worstCase = (model: string) => ({
      model,
      inputTokens,
      outputTokens: options?.maxOutputTokens ?? 4096,
    });
    let baseModelName = this.pickModel(this.requestedModelFor(options));
    // acabou o gasto do dia: a chamada segue pelo modelo padrão, que é grátis
    if (baseModelName !== this.model && !(await this.spend.allows(worstCase(baseModelName)))) {
      baseModelName = this.model;
    }
    let currentModelName = baseModelName;
    let model = this.genAI.getGenerativeModel({ model: currentModelName });
    let triedFallback = false;
    const canFallBack = () =>
      !triedFallback &&
      baseModelName === this.model &&
      Boolean(this.fallbackModel) &&
      this.fallbackModel !== baseModelName;
    const switchToFallback = () => {
      currentModelName = this.fallbackModel ?? currentModelName;
      model = this.genAI.getGenerativeModel({ model: currentModelName });
      triedFallback = true;
    };

    const buildGenerationConfig = (modelName: string) => ({
      temperature: options?.temperature ?? 0.8,
      topK: options?.topK ?? 1,
      topP: options?.topP ?? 1,
      maxOutputTokens: options?.maxOutputTokens ?? 4096,
      responseMimeType: this.shouldUseJsonMode(options?.responseMimeType, modelName),
      ...this.thinkingConfigFor(modelName),
    });

    const safetySettings: {
      category: HarmCategory;
      threshold: HarmBlockThreshold;
    }[] = [
      {
        category: HarmCategory.HARM_CATEGORY_HARASSMENT,
        threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
      },
      {
        category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
        threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
      },
      {
        category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
        threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
      },
      {
        category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
        threshold: HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE,
      },
    ];

    const maxRetries = 4;
    let attempt = 0;
    let lastError: { status?: number; code?: number; message?: string } | null = null;

    const isTransientOverload = (status: number | undefined, message: string) => {
      const numericStatus = Number(status);
      if ([429, 500, 502, 503, 504].includes(numericStatus)) return true;
      return /overloaded|service unavailable|temporarily unavailable|try again later/i.test(message);
    };

    while (attempt <= maxRetries) {
      // fora do `try`: teto atingido não é falha para tentar de novo
      const charge = await this.spend.reserve(worstCase(currentModelName));
      try {
        const generationConfig = buildGenerationConfig(currentModelName);
        const result = await model.generateContent({
          contents: [{ role: 'user', parts: [{ text: prompt }] }],
          generationConfig,
          safetySettings,
        });
        const text = visibleResponseText(result.response);
        await charge.settle({
          model: currentModelName,
          ...billedTokens(result.response.usageMetadata, {
            input: inputTokens,
            output: options?.maxOutputTokens ?? 4096,
          }),
        });
        this.trackModelUsage(currentModelName);
        if (!text.trim()) {
          const finishReason = result.response.candidates?.[0]?.finishReason ?? '?';
          this.logger.warn(
            `[${tag}] model=${this.sanitizeModelNameForLog(currentModelName)} sem texto (finishReason=${finishReason})`,
          );
          // sem texto o modelo padrão falhou do mesmo jeito: vai para o de reserva
          if (canFallBack()) {
            switchToFallback();
            continue;
          }
        }
        this.logger.log(`[${tag}] model=${this.sanitizeModelNameForLog(currentModelName)}`);
        return text;
      } catch (err: unknown) {
        charge.release();
        const errObj = err as { status?: number; code?: number; message?: string };
        const status = errObj.status || errObj.code;
        const message = typeof errObj.message === 'string' ? errObj.message : String(err);

        // Falha no modelo padrão: troca imediatamente para o fallback, sem novos retries.
        if (canFallBack()) {
          console.warn(
            `[GeminiService] Modelo "${this.sanitizeModelNameForLog(baseModelName)}" falhou (status=${this.sanitizeForLog(String(status ?? ''), 10)}). Usando fallback "${this.sanitizeModelNameForLog(this.fallbackModel ?? '')}".`,
          );
          switchToFallback();
          continue;
        }

        if (status === 429 && attempt < maxRetries) {
          const delay = Math.min(1000 * Math.pow(2, attempt), 10000) + Math.floor(Math.random() * 300);
          await new Promise((resolve) => setTimeout(resolve, delay));
          attempt++;
          continue;
        }

        if (isTransientOverload(status, message) && attempt < maxRetries) {
          const delay = Math.min(800 * Math.pow(2, attempt), 8000) + Math.floor(Math.random() * 300);
          await new Promise((resolve) => setTimeout(resolve, delay));
          attempt++;
          continue;
        }

        lastError = errObj;
        break;
      }
    }

    this.logger.warn(`[${tag}] falhou depois das tentativas`);
    if (lastError && (lastError.status === 429 || lastError.code === 429)) {
      // o filtro global responde 429; `code: 'RATE_LIMIT'` continua no erro para quem já o lia
      throw new AiRateLimitError('Gemini rate limit after retries');
    }

    throw new Error('Falha ao gerar conteúdo com a IA do Gemini');
  }
}
