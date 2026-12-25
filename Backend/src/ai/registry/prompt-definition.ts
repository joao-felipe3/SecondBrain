import type { z } from 'zod';

/**
 * Um prompt do registro (Fase 7, Onda D, item 9). O texto continua montado pelas funções puras de `ai/prompts/`;
 * o registro dá a cada uma um id estável, uma versão, o modelo preferido, o formato e o esquema da saída e o
 * orçamento de tokens. O executor registra `id@versão` em cada chamada.
 *
 * Mudou o texto de um prompt? Suba a `version`: assim dá para saber, pelo log, qual versão gerou cada resultado.
 */
export type PromptModel = 'default' | 'strong';

/** Como ler a resposta: um objeto JSON, um array JSON ou texto corrido. */
export type PromptFormat = 'object' | 'array' | 'text';

export interface PromptBudget {
  /** Teto do prompt montado, em tokens estimados. Chamadas com histórico cortam o histórico para caber. */
  maxPromptTokens: number;
}

/** Limites do saneamento da saída (item 10). */
export interface SanitizeLimits {
  /** Tamanho máximo de cada texto da saída, em caracteres. */
  maxStringLength: number;
  /** Itens máximos de cada lista da saída. */
  maxArrayItems: number;
  /** Profundidade máxima de objetos e listas aninhados. */
  maxDepth: number;
}

export interface PromptDefinition<TArgs extends unknown[] = never[], TOut = unknown> {
  readonly id: string;
  readonly version: number;
  readonly description: string;
  /** `strong` só quando o modelo forte é a escolha certa; quem chama ainda pode passar outro modelo. */
  readonly model: PromptModel;
  readonly format: PromptFormat;
  /** A montagem do texto: a função pura de `ai/prompts/`. */
  readonly build: (...args: TArgs) => string;
  /**
   * O formato da saída. É um esquema de forma (tipos, campos, faixas que a resposta promete); as regras de negócio
   * de cada funcionalidade continuam no serviço dela.
   */
  readonly output: z.ZodType<TOut>;
  readonly budget: PromptBudget;
  readonly limits?: Partial<SanitizeLimits>;
}

/** Ajuda o TypeScript a guardar os tipos de cada entrada do catálogo. */
export function definePrompt<TArgs extends unknown[], TOut>(
  definition: PromptDefinition<TArgs, TOut>,
): PromptDefinition<TArgs, TOut> {
  return definition;
}
