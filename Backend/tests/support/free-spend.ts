import type { AiBudgetService } from '../../src/ai/services/core/ai-budget.service';

/** Teto de gasto que nunca recusa, para testes que não são sobre dinheiro. */
export const freeSpend = (): AiBudgetService =>
  ({
    allows: () => Promise.resolve(true),
    reserve: () => Promise.resolve({ settle: () => Promise.resolve(), release: () => undefined }),
  }) as unknown as AiBudgetService;
