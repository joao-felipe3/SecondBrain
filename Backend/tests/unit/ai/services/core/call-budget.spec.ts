import {
  BudgetExceededError,
  CallBudget,
  currentCallBudget,
  runWithCallBudget,
} from '@src/ai/services/core/call-budget';
import { freeSpend } from '../../../../support/free-spend';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';

const executor = () =>
  new GeminiExecutorService(
    {
      get: (key: string) => (key === 'GEMINI_API_KEY' ? 'chave' : undefined),
    } as never,
    freeSpend(),
  );

describe('CallBudget', () => {
  it('conta chamadas e para ao passar do teto', () => {
    const budget = new CallBudget({ maxCalls: 2, maxSearches: 1 });
    budget.chargeCall();
    budget.chargeCall();
    expect(() => budget.chargeCall()).toThrow(BudgetExceededError);
    expect(budget.snapshot()).toMatchObject({ calls: 2, searches: 0 });
  });

  it('a pesquisa conta nos dois totais e tem teto próprio', () => {
    const budget = new CallBudget({ maxCalls: 5, maxSearches: 1 });
    budget.chargeSearch();
    expect(budget.snapshot()).toMatchObject({ calls: 1, searches: 1 });
    expect(() => budget.chargeSearch()).toThrow(/pesquisa/);
    // a recusa não gasta nada
    expect(budget.snapshot()).toMatchObject({ calls: 1, searches: 1 });
  });

  it('uma pesquisa recusada pelo teto de chamadas não conta como pesquisa', () => {
    const budget = new CallBudget({ maxCalls: 1, maxSearches: 3 });
    budget.chargeCall();
    expect(() => budget.chargeSearch()).toThrow(BudgetExceededError);
    expect(budget.snapshot().searches).toBe(0);
  });

  it('o contexto vale para quem foi chamado dentro e some depois', async () => {
    const budget = new CallBudget({ maxCalls: 1, maxSearches: 1 });
    expect(currentCallBudget()).toBeUndefined();
    await runWithCallBudget(budget, async () => {
      await Promise.resolve();
      expect(currentCallBudget()).toBe(budget);
    });
    expect(currentCallBudget()).toBeUndefined();
  });
});

describe('GeminiExecutorService com orçamento', () => {
  it('sem execução do agente nada é contado nem barrado', async () => {
    // em teste o executor recusa a chamada, mas por estar desligado, não por orçamento
    await expect(executor().generateContent('oi')).rejects.toThrow(/desabilitado/);
  });

  it('cada chamada gasta do orçamento e a que passa do teto é barrada antes de sair', async () => {
    const budget = new CallBudget({ maxCalls: 2, maxSearches: 1 });
    const gemini = executor();
    await runWithCallBudget(budget, async () => {
      await expect(gemini.generateContent('a')).rejects.toThrow(/desabilitado/);
      await expect(gemini.generateContent('b')).rejects.toThrow(/desabilitado/);
      await expect(gemini.generateContent('c')).rejects.toBeInstanceOf(BudgetExceededError);
    });
    expect(budget.snapshot().calls).toBe(2);
  });

  it('a pesquisa na web gasta do orçamento de pesquisas', async () => {
    const budget = new CallBudget({ maxCalls: 9, maxSearches: 1 });
    const gemini = executor();
    await runWithCallBudget(budget, async () => {
      await expect(gemini.searchGrounded('x')).rejects.toThrow(/desabilitado/);
      await expect(gemini.searchGrounded('y')).rejects.toBeInstanceOf(BudgetExceededError);
    });
    expect(budget.snapshot()).toMatchObject({ calls: 1, searches: 1 });
  });
});
