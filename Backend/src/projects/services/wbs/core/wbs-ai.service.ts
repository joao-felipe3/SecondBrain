import { Injectable, Logger } from '@nestjs/common';
import { GeminiExecutorService } from '../../../../ai/services/core/gemini-executor.service';
import {
  buildWbsGenerationPrompt,
  buildWbsDecompositionPrompt,
  buildAuditPrompt,
  buildFixMonotonyPrompt,
  buildWbsThemeMapPrompt,
} from '../../../../ai/prompts';
import { extractJsonArray, extractJsonObject } from '../../../../ai/guardrails/json-output';
import { sanitizeAiText } from '../../../../ai/guardrails/sanitize-output';
import { generateValidated, requireAiValue } from '../../../../ai/guardrails/validated-generation';
import {
  AuditAction,
  AuditDiagnosis,
  AuditLeafDiscrepancyAiInput,
  AuditLeafDiscrepancyAiResult,
  GenerateWbsInput,
  WbsThemeMapAiOutput,
  FixMonotonyBatchParams,
} from '../../../interfaces';
import type { WbsThemeMapPromptInput } from '../../../../ai/prompts/projects/wbs.prompts';

import { AiOutputInvalidError } from '../../../../ai/guardrails/validated-generation';
import { promptTag } from '../../../../ai/registry/prompt-registry';
import { AiUnavailableError } from '../../../../shared/errors';

@Injectable()
export class WbsAiService {
  private readonly logger = new Logger(WbsAiService.name);

  constructor(private readonly geminiExecutor: GeminiExecutorService) {}

  /** Etapa 1: sintetiza temas e marcos com saída validada pelo catálogo de prompts. */
  async generateThemeMap(input: WbsThemeMapPromptInput): Promise<WbsThemeMapAiOutput> {
    return generateValidated(
      this.geminiExecutor,
      'projects.wbs-theme-map',
      buildWbsThemeMapPrompt(input),
      { responseMimeType: 'application/json', maxOutputTokens: 4096, temperature: 0.2 },
    );
  }

  // Generate WBS nodes from a SMART objective
  async generateWbs(smartObjective: GenerateWbsInput): Promise<Record<string, unknown>[]> {
    const prompt = buildWbsGenerationPrompt(smartObjective);
    // Modelos sem JSON mode (ex.: Gemma) às vezes respondem com texto em volta do JSON.
    // extractJsonArray isola o array, repara e salva o que for possível; se nada sair,
    // pede uma nova resposta uma vez. Falhas da própria chamada à IA não são repetidas aqui
    // (o GeminiExecutorService já faz os retries de quota e sobrecarga).
    const maxParseAttempts = 2;
    let lastParseError: unknown = null;
    // WBS dimensionada pelo esforço pode ter dezenas de pacotes: o JSON não cabe nos 4096 padrão
    const packageCount = Number(smartObjective.packageCount) || 0;
    const call = () =>
      packageCount > 12
        ? this.geminiExecutor.generateContent(prompt, {
            maxOutputTokens: 8192,
            promptId: 'projects.wbs-generation',
          })
        : this.geminiExecutor.generateContent(prompt, { promptId: 'projects.wbs-generation' });

    for (let attempt = 1; attempt <= maxParseAttempts; attempt++) {
      const response = await call().catch((error: unknown) => {
        this.logger.error('Erro ao gerar WBS', error instanceof Error ? error.stack : String(error));
        throw new AiUnavailableError('Não foi possível gerar a WBS com IA');
      });

      try {
        return requireAiValue('projects.wbs-generation', extractJsonArray(response));
      } catch (error) {
        lastParseError = error;
        this.logger.warn(`Resposta sem JSON utilizável (tentativa ${attempt}/${maxParseAttempts}).`);
      }
    }

    this.logger.error(
      'Erro ao gerar WBS',
      lastParseError instanceof Error ? lastParseError.stack : String(lastParseError),
    );
    throw new AiUnavailableError('Não foi possível gerar a WBS com IA');
  }

  // Suggest decomposition for a WBS node violating 8/80
  async suggestDecomposition(node: {
    name: string;
    description?: string;
    estimatedHours: number;
  }): Promise<string> {
    const prompt = buildWbsDecompositionPrompt(node);
    try {
      const answer = await this.geminiExecutor.generateContent(prompt, {
        promptId: 'projects.wbs-decomposition',
      });
      return sanitizeAiText(answer, 20_000);
    } catch (error) {
      this.logger.error(
        'Erro ao gerar sugestão de decomposição',
        error instanceof Error ? error.stack : String(error),
      );
      throw new AiUnavailableError('Não foi possível gerar sugestão de decomposição');
    }
  }

  // Audit discrepancy between WBS leaf node estimate and generated micro-tasks
  async auditLeafDiscrepancy(
    params: AuditLeafDiscrepancyAiInput,
  ): Promise<AuditLeafDiscrepancyAiResult> {
    const prompt = buildAuditPrompt(params);
    const attemptCall = async (maxOutputTokens: number, temperature: number) => {
      const response = await this.geminiExecutor.generateContent(prompt, {
        model: params.modelOverride,
        responseMimeType: 'application/json',
        maxOutputTokens,
        temperature,
        promptId: 'projects.wbs-audit',
      });
      return requireAiValue('projects.wbs-audit', extractJsonObject(response));
    };

    const parsed = await attemptCall(2048, 0.2).catch(() => attemptCall(4096, 0.1));

    const diagnosisRaw = String(parsed?.diagnosis || '').trim();
    const knownDiagnoses: AuditDiagnosis[] = ['gold_plating', 'mixed', 'overestimated', 'incomplete'];
    const diagnosis: AuditDiagnosis = knownDiagnoses.find((d) => d === diagnosisRaw) ?? 'underestimated';

    const suggestedActionRaw = String(parsed?.suggestedAction || '').trim();
    const suggestedAction: AuditAction =
      suggestedActionRaw === 'simplify' || suggestedActionRaw === 'regenerate'
        ? suggestedActionRaw
        : 'rebaseline';

    const rationale = String(parsed?.rationale || '').trim() || 'Sem justificativa.';
    let suggestedEstimatedHours: number | undefined;

    if (parsed?.suggestedEstimatedHours !== undefined && parsed?.suggestedEstimatedHours !== null) {
      const parsedHours = this.parseHoursValue(parsed.suggestedEstimatedHours);
      if (parsedHours !== undefined) {
        suggestedEstimatedHours = Math.round(parsedHours * 2) / 2;
      }
    }

    return { diagnosis, rationale, suggestedAction, suggestedEstimatedHours };
  }

  // Regenerate a batch of drafts to resolve monotony issues
  async fixMonotonyBatch(params: FixMonotonyBatchParams): Promise<Record<string, unknown>[]> {
    const prompt = buildFixMonotonyPrompt(params);
    const tag = promptTag('projects.fix-monotony');

    const attempt = async (opts: { maxOutputTokens: number; temperature: number }) => {
      const response = await this.geminiExecutor.generateContent(prompt, {
        responseMimeType: 'application/json',
        maxOutputTokens: opts.maxOutputTokens,
        temperature: opts.temperature,
        model: params.modelOverride,
        promptId: 'projects.fix-monotony',
      });
      // resposta que não dá para ler, ou com a quantidade errada, é saída fora do formato (vale outra tentativa);
      // falha da chamada em si não (o executor já repetiu)
      let parsed: Record<string, unknown>[];
      try {
        parsed = requireAiValue('projects.fix-monotony', extractJsonArray(response));
      } catch (error) {
        throw new AiOutputInvalidError(tag, (error as Error)?.message ?? String(error));
      }
      if (!Array.isArray(parsed) || parsed.length !== params.indices.length) {
        throw new AiOutputInvalidError(
          tag,
          `IA retornou ${Array.isArray(parsed) ? parsed.length : 0} itens; esperado ${params.indices.length}`,
        );
      }
      return parsed;
    };

    try {
      return await attempt({ maxOutputTokens: 1400, temperature: 0.65 });
    } catch (err: unknown) {
      if (err instanceof AiOutputInvalidError) {
        return await attempt({ maxOutputTokens: 2200, temperature: 0.35 });
      } else {
        throw err;
      }
    }
  }

  private parseHoursValue(value: unknown): number | undefined {
    if (value === undefined || value === null) return undefined;
    if (typeof value === 'number') {
      return Number.isFinite(value) && value > 0 ? value : undefined;
    }
    if (typeof value !== 'string') return undefined;
    const raw = value.trim();
    if (!raw) return undefined;
    const match = raw.match(/\d+(?:[.,]\d+)?/);
    if (!match) return undefined;
    const normalized = match[0].replace(',', '.');
    const n = Number(normalized);
    return Number.isFinite(n) && n > 0 ? n : undefined;
  }
}
