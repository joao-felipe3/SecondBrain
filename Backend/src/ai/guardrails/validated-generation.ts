import { z } from 'zod';
import { extractJsonArray, extractJsonObject } from '../../projects/services/wbs/utils/json-parser.util';
import { getPrompt, promptTag, type PromptId, type PromptOutput } from '../registry/prompt-registry';
import type { PromptDefinition } from '../registry/prompt-definition';
import { sanitizeAiValue } from './sanitize-output';

/** As opções de geração que o executor aceita, mais o id do prompt. */
export interface GenerateOptions {
  model?: string;
  responseMimeType?: string;
  maxOutputTokens?: number;
  temperature?: number;
  topK?: number;
  topP?: number;
  promptId?: PromptId;
}

/** Quem gera o texto: o `GeminiExecutorService` (ou um falso, nos testes). */
export interface TextGenerator {
  generateContent(prompt: string, options?: GenerateOptions): Promise<string>;
}

/**
 * A IA respondeu duas vezes fora do formato do prompt. Quem chama cai na regra local que já tinha como plano B.
 * Não é erro de domínio: sem tratamento, segue virando 500, como qualquer falha da IA antes.
 */
export class AiOutputInvalidError extends Error {
  constructor(
    readonly promptTag: string,
    readonly issues: string,
  ) {
    super(`Saída da IA fora do formato (${promptTag}): ${issues}`);
    this.name = 'AiOutputInvalidError';
  }
}

export type ParsedOutput<T> = { ok: true; value: T } | { ok: false; error: string };

const MAX_ISSUES_LENGTH = 600;

function shorten(text: string): string {
  const single = text.replace(/\s+/g, ' ').trim();
  return single.length > MAX_ISSUES_LENGTH ? `${single.slice(0, MAX_ISSUES_LENGTH)}…` : single;
}

/** Lê a resposta no formato do prompt, saneia e valida com o esquema do registro. Não lança. */
export function parseAiOutput<T>(definition: PromptDefinition<any[], T>, raw: string): ParsedOutput<T> {
  let value: unknown;
  try {
    if (definition.format === 'text') value = String(raw ?? '').trim();
    else if (definition.format === 'array') value = extractJsonArray(raw);
    else value = extractJsonObject(raw);
  } catch (error) {
    return { ok: false, error: shorten(`JSON inválido: ${(error as Error)?.message ?? String(error)}`) };
  }

  const clean = sanitizeAiValue(value, definition.limits);
  const result = definition.output.safeParse(clean);
  if (result.success) return { ok: true, value: result.data };
  return { ok: false, error: shorten(z.prettifyError(result.error)) };
}

/**
 * O pedido da nova tentativa: o prompt original, sem mudança, com o erro anexado no fim. O texto do erro vem do
 * esquema (nomes de campo e o problema), não da resposta da IA.
 */
export function withValidationFeedback(prompt: string, issues: string): string {
  return `${prompt}

ATENÇÃO: a resposta anterior foi rejeitada porque não seguiu o formato pedido.
Problema encontrado: ${issues}
Responda de novo seguindo exatamente o formato pedido acima, sem texto fora dele.`;
}

/**
 * Gera e valida a saída de um prompt do registro (Fase 7, Onda D, item 10). Saída inválida ganha UMA nova tentativa
 * com o erro anexado; se falhar de novo, lança `AiOutputInvalidError` e quem chama usa a regra local. Erros da
 * chamada em si (crédito, limite de uso, rede) sobem direto, sem nova tentativa aqui: o executor já cuida deles.
 */
export async function generateValidated<Id extends PromptId>(
  generator: TextGenerator,
  promptId: Id,
  prompt: string,
  options: Omit<GenerateOptions, 'promptId'> = {},
): Promise<PromptOutput<Id>> {
  const definition = getPrompt(promptId) as unknown as PromptDefinition<any[], PromptOutput<Id>>;
  const callOptions: GenerateOptions = { ...options, promptId };

  const first = parseAiOutput(definition, await generator.generateContent(prompt, callOptions));
  if (first.ok) return first.value;

  const retryPrompt = withValidationFeedback(prompt, first.error);
  const second = parseAiOutput(definition, await generator.generateContent(retryPrompt, callOptions));
  if (second.ok) return second.value;

  throw new AiOutputInvalidError(promptTag(promptId), second.error);
}
