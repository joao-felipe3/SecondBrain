/**
 * Preço da IA em dólares, para o teto diário de gasto (Fase 17). Conferido em 22/12/2026 na página oficial
 * (https://ai.google.dev/gemini-api/docs/pricing), e o `gemini-embedding-2` em 24/12/2026. É uma estimativa por cima: ignora as cotas grátis de busca, e
 * modelo que não está na tabela conta pelo preço mais alto da lista.
 */
interface ModelPrice {
  /** por milhão de tokens; a saída inclui o raciocínio */
  input: number;
  output: number;
  /** por pedido (música) */
  request?: number;
}

const UNKNOWN: ModelPrice = { input: 4, output: 20 };

const PRICES: [RegExp, ModelPrice][] = [
  // o Google não cobra o Gemma: ele só existe no plano grátis
  [/^gemma-/, { input: 0, output: 0 }],
  [/^gemini-embedding-2/, { input: 0.2, output: 0 }],
  [/^gemini-embedding/, { input: 0.15, output: 0 }],
  [/^gemini-2\.5-flash-lite/, { input: 0.1, output: 0.4 }],
  [/^gemini-3\.5-flash-lite/, { input: 0.3, output: 2.5 }],
  // os outros Flash, pelo preço que passa a valer em 01/01/2027
  [/^gemini-[\d.]+-flash(?!-lite)/, { input: 1.5, output: 7.5 }],
  [/^lyria-3-clip/, { input: 0, output: 0, request: 0.04 }],
];

export function priceOf(model: string): ModelPrice {
  const name = model.toLowerCase().replace(/^models\//, '');
  return PRICES.find(([pattern]) => pattern.test(name))?.[1] ?? UNKNOWN;
}

/** Nos modelos 3.x cada pesquisa feita é cobrada; nos anteriores, o pedido inteiro. */
export function searchCost(model: string, searches: number): number {
  if (searches <= 0) return 0;
  const generation = Number(/gemini-(\d+)/i.exec(model)?.[1] ?? 0);
  return generation >= 3 || /^deep-research/i.test(model) ? searches * 0.014 : 0.035;
}

export interface AiUsage {
  model: string;
  inputTokens?: number;
  outputTokens?: number;
  searches?: number;
  /** Valor fechado em dólares, quando os tokens só são conhecidos no fim (pesquisa profunda) */
  estimatedUsd?: number;
}

export function costOf(usage: AiUsage): number {
  if (usage.estimatedUsd !== undefined) return usage.estimatedUsd;
  const price = priceOf(usage.model);
  return (
    ((usage.inputTokens ?? 0) * price.input + (usage.outputTokens ?? 0) * price.output) / 1_000_000 +
    (price.request ?? 0) +
    searchCost(usage.model, usage.searches ?? 0)
  );
}
