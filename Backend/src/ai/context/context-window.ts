import { getPrompt, type PromptId } from '../registry/prompt-registry';

/**
 * Janela de contexto (Fase 7, Onda D, item 11). Estima os tokens do prompt e, nas chamadas com histórico, corta o
 * histórico para caber no orçamento do prompt no registro. As instruções (o molde do prompt) nunca são cortadas: só
 * os itens do histórico, dos mais antigos para os mais novos, e por último o tamanho de cada item.
 */

/** Heurística: ~4 caracteres por token em português com JSON. Erra para mais em texto com muito acento. */
export const CHARS_PER_TOKEN = 4;

export function estimateTokens(text: string): number {
  return Math.ceil(String(text ?? '').length / CHARS_PER_TOKEN);
}

/** Contagem exata, quando há (o `countTokens` do SDK). Sem ela, só a heurística. */
export type TokenCounter = (text: string) => Promise<number>;

export interface FitHistoryOptions<T> {
  /** Teto em tokens. Sem ele, o orçamento do prompt no registro. */
  budgetTokens?: number;
  /** O prompt do registro (dá o orçamento). */
  promptId?: PromptId;
  /** O histórico, do mais antigo para o mais novo. */
  history: T[];
  /** Monta o prompt inteiro (instruções + histórico) com o histórico dado. */
  build: (history: T[]) => string;
  /** Quantos itens mais novos ficam sempre, mesmo acima do orçamento (padrão 1). */
  keepLast?: number;
  /**
   * O que vai no lugar de um item antigo tirado. Sem isso, o item sai da lista. Com isso, a numeração do histórico
   * (ex.: "Pergunta 3") continua certa.
   */
  omit?: (item: T) => T;
  /** Encurta um item para no máximo `maxChars` (último recurso, nos itens que ficaram). */
  shorten?: (item: T, maxChars: number) => T;
  /** Contagem exata, para confirmar no fim. */
  countTokens?: TokenCounter;
}

export interface FitHistoryResult<T> {
  prompt: string;
  history: T[];
  tokens: number;
  /** Itens antigos tirados ou trocados pelo marcador. */
  omitted: number;
  /** Itens encurtados. */
  shortened: boolean;
  /** Mesmo cortando tudo que podia, não coube (as instruções e os itens fixos já passam do orçamento). */
  overBudget: boolean;
}

const MIN_ITEM_CHARS = 200;

/** Corta um texto no limite, com reticências. */
export function shortenText(text: string, maxChars: number): string {
  return text.length <= maxChars ? text : `${text.slice(0, Math.max(0, maxChars - 1))}…`;
}

export class ContextWindowManager {
  /** Orçamento do prompt no registro. */
  static budgetFor(promptId: PromptId): number {
    return getPrompt(promptId).budget.maxPromptTokens;
  }

  /** Cabe o histórico no orçamento. Nunca mexe nas instruções. */
  static async fitHistory<T>(options: FitHistoryOptions<T>): Promise<FitHistoryResult<T>> {
    const budget =
      options.budgetTokens ??
      (options.promptId ? ContextWindowManager.budgetFor(options.promptId) : undefined);
    if (budget === undefined) throw new Error('fitHistory precisa de budgetTokens ou promptId');

    const keepLast = Math.max(0, options.keepLast ?? 1);
    let history = [...options.history];
    let omitted = 0;
    let shortened = false;

    const measure = (items: T[]) => {
      const prompt = options.build(items);
      return { prompt, tokens: estimateTokens(prompt) };
    };

    let current = measure(history);

    // 1) tira (ou troca pelo marcador) os mais antigos, preservando os `keepLast` mais novos
    const removable = Math.max(0, history.length - keepLast);
    for (let i = 0; i < removable && current.tokens > budget; i++) {
      if (options.omit) {
        history[i] = options.omit(history[i]);
      } else {
        history = history.slice(1);
      }
      omitted++;
      current = measure(history);
      if (!options.omit && history.length <= keepLast) break;
    }

    // 2) ainda grande: encurta os itens que ficaram, cada vez mais, até o mínimo
    if (current.tokens > budget && options.shorten && history.length) {
      // começa no tamanho do prompt inteiro (nenhum item é maior) e vai pela metade
      let maxChars = Math.max(current.prompt.length, MIN_ITEM_CHARS);
      while (current.tokens > budget && maxChars > MIN_ITEM_CHARS) {
        maxChars = Math.max(MIN_ITEM_CHARS, Math.floor(maxChars / 2));
        history = history.map((item) => options.shorten!(item, maxChars));
        shortened = true;
        current = measure(history);
      }
    }

    // 3) confirma com a contagem exata, se houver; a heurística já fez o trabalho grosso
    let tokens = current.tokens;
    if (options.countTokens) {
      try {
        tokens = await options.countTokens(current.prompt);
      } catch {
        // sem contagem exata (rede, modelo): fica a estimativa
      }
    }

    return {
      prompt: current.prompt,
      history,
      tokens,
      omitted,
      shortened,
      overBudget: tokens > budget,
    };
  }
}
