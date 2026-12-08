import { AsyncLocalStorage } from 'node:async_hooks';

export type BudgetKind = 'calls' | 'searches';

/** O teto da execução foi atingido: quem chama para e mostra o que já conseguiu. */
export class BudgetExceededError extends Error {
  constructor(
    readonly kind: BudgetKind,
    readonly limit: number,
  ) {
    super(
      kind === 'calls'
        ? `Teto de ${limit} chamadas de IA desta execução atingido`
        : `Teto de ${limit} pesquisa(s) forte(s) desta execução atingido`,
    );
    this.name = 'BudgetExceededError';
  }
}

export interface CallBudgetLimits {
  maxCalls: number;
  maxSearches: number;
}

export interface CallBudgetSnapshot extends CallBudgetLimits {
  calls: number;
  searches: number;
}

/**
 * Orçamento de chamadas de IA de uma execução do agente. Uma pesquisa com busca na web conta nos dois totais (é uma
 * chamada e também uma pesquisa). O que se conta é cada chamada pedida ao executor: as repetições de quota e de
 * sobrecarga dentro dela não geram resposta nova e ficam de fora; já uma nova pergunta por JSON inválido é outra
 * chamada e conta.
 */
export class CallBudget {
  private calls = 0;
  private searches = 0;

  constructor(private readonly limits: CallBudgetLimits) {}

  chargeCall(): void {
    if (this.calls >= this.limits.maxCalls) throw new BudgetExceededError('calls', this.limits.maxCalls);
    this.calls++;
  }

  chargeSearch(): void {
    if (this.searches >= this.limits.maxSearches) {
      throw new BudgetExceededError('searches', this.limits.maxSearches);
    }
    this.chargeCall();
    this.searches++;
  }

  snapshot(): CallBudgetSnapshot {
    return { ...this.limits, calls: this.calls, searches: this.searches };
  }
}

const storage = new AsyncLocalStorage<CallBudget>();

/** Roda `fn` com o orçamento ligado: toda chamada de IA feita dentro dela (mesmo em serviços aninhados) conta. */
export function runWithCallBudget<T>(budget: CallBudget, fn: () => Promise<T>): Promise<T> {
  return storage.run(budget, fn);
}

export function currentCallBudget(): CallBudget | undefined {
  return storage.getStore();
}
