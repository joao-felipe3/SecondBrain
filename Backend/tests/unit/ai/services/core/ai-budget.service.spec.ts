import { Logger } from '@nestjs/common';
import mongoose, { type Model } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AiBudgetService, dailyBudgetUsd } from '@src/ai/services/core/ai-budget.service';
import { costOf } from '@src/ai/services/core/ai-pricing';
import {
  AiSpendDay,
  AiSpendDaySchema,
  type AiSpendDayDocument,
} from '@src/ai/services/core/ai-spend-day.schema';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { AiBudgetError } from '@src/shared/errors';

jest.setTimeout(120_000);

const SONG = { model: 'lyria-3-clip-preview' }; // US$ 0,04

describe('teto diário de gasto com IA', () => {
  const env = { ...process.env };
  let mongo: MongoMemoryServer;
  let days: Model<AiSpendDayDocument>;
  const publish = jest.fn();
  const service = () => new AiBudgetService(days, { publish } as never);

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    await mongoose.connect(mongo.getUri());
    days = mongoose.model(AiSpendDay.name, AiSpendDaySchema) as unknown as Model<AiSpendDayDocument>;
    await days.init();
  });
  afterAll(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  beforeEach(async () => {
    await days.deleteMany({});
    publish.mockClear();
    process.env.AI_DAILY_BUDGET_USD = '0.1';
  });
  afterEach(() => {
    process.env = { ...env };
    jest.restoreAllMocks();
  });

  it('calcula o custo por modelo; modelo desconhecido conta pelo mais caro', () => {
    const million = { inputTokens: 1_000_000, outputTokens: 1_000_000 };
    expect(costOf({ model: 'gemma-4-31b-it', ...million })).toBe(0);
    expect(costOf({ model: 'gemini-2.5-flash-lite', ...million })).toBeCloseTo(0.5);
    expect(costOf({ model: 'gemini-3.5-flash-lite', ...million })).toBeCloseTo(2.8);
    expect(costOf({ model: 'gemini-3.1-pro-preview', ...million })).toBeCloseTo(24);
    expect(costOf({ model: 'gemini-3.5-flash-lite', searches: 2 })).toBeCloseTo(0.028);
    expect(costOf({ model: 'gemini-2.5-flash-lite', searches: 4 })).toBeCloseTo(0.035);
    expect(costOf(SONG)).toBe(0.04);
  });

  it('o padrão é US$ 1, e valor inválido não tira o teto', () => {
    delete process.env.AI_DAILY_BUDGET_USD;
    expect(dailyBudgetUsd()).toBe(1);
    process.env.AI_DAILY_BUDGET_USD = 'um';
    expect(dailyBudgetUsd()).toBe(1);
    process.env.AI_DAILY_BUDGET_USD = '-3';
    expect(dailyBudgetUsd()).toBe(1);
  });

  it('soma no banco, recusa o que passa e avisa uma vez só; reiniciar não zera', async () => {
    await (await service().reserve(SONG)).settle(SONG);
    await (await service().reserve(SONG)).settle(SONG);
    const restarted = service();
    await expect(restarted.reserve(SONG)).rejects.toBeInstanceOf(AiBudgetError);
    await expect(restarted.reserve(SONG)).rejects.toBeInstanceOf(AiBudgetError);
    expect(await restarted.allows(SONG)).toBe(false);
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(
      'ai.budget_reached',
      expect.objectContaining({ limitUsd: 0.1 }),
    );
    expect((await days.findOne().lean())?.usd).toBeCloseTo(0.08);
  });

  it('chamadas ao mesmo tempo não passam juntas do teto', async () => {
    const budget = service();
    const results = await Promise.allSettled(Array.from({ length: 6 }, () => budget.reserve(SONG)));
    expect(results.filter((r) => r.status === 'fulfilled').length).toBeLessThanOrEqual(2);
  });

  it('chamada que falhou devolve a reserva; gravar duas vezes conta uma', async () => {
    const budget = service();
    for (let i = 0; i < 5; i++) (await budget.reserve(SONG)).release();
    const charge = await budget.reserve(SONG);
    await charge.settle(SONG);
    await charge.settle(SONG);
    expect((await days.findOne().lean())?.usd).toBeCloseTo(0.04);
  });

  it('modelo grátis responde mesmo com o teto em zero, e zero não gera aviso', async () => {
    process.env.AI_DAILY_BUDGET_USD = '0';
    const free = await service().reserve({ model: 'gemma-4-31b-it', inputTokens: 9_999_999 });
    await free.settle({ model: 'gemma-4-31b-it' });
    await expect(service().reserve(SONG)).rejects.toThrow(/desligada/);
    expect(publish).not.toHaveBeenCalled();
  });

  describe('no executor', () => {
    const used: string[] = [];
    const executor = (generate: (model: string) => unknown) => {
      process.env.NODE_ENV = 'development';
      used.length = 0;
      const config: Record<string, string> = {
        GEMINI_API_KEY: 'chave',
        GEMINI_MODEL: 'gemma-4-31b-it',
        GEMINI_FALLBACK_MODEL: 'gemini-2.5-flash-lite',
        GEMINI_STRONG_MODEL: 'gemini-3.5-flash-lite',
      };
      const target = new GeminiExecutorService(
        { get: (key: string) => config[key] } as never,
        service(),
      );
      (target as unknown as { genAI: unknown }).genAI = {
        getGenerativeModel: ({ model }: { model: string }) => ({
          generateContent: () => {
            used.push(model);
            return Promise.resolve(generate(model));
          },
        }),
      };
      return target;
    };
    const answer = {
      response: {
        text: () => 'ok',
        // 1000 de raciocínio que o SDK antigo só mostra no total
        usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 1000, totalTokenCount: 3000 },
      },
    };

    it('grava o gasto real, com o raciocínio, e depois do teto troca o modelo pago pelo grátis', async () => {
      const target = executor(() => answer);
      await target.generateContent('oi', { model: 'gemini-3.5-flash-lite' });
      expect((await days.findOne().lean())?.usd).toBeCloseTo((1000 * 0.3 + 2000 * 2.5) / 1e6, 6);
      await days.updateOne({}, { usd: 0.1 });
      await expect(target.generateContent('oi', { model: 'gemini-3.5-flash-lite' })).resolves.toBe('ok');
      expect(used).toEqual(['gemini-3.5-flash-lite', 'gemma-4-31b-it']);
    });

    it('com o teto atingido, a falha do modelo grátis não chama a reserva paga', async () => {
      process.env.AI_DAILY_BUDGET_USD = '0';
      jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      const target = executor(() => {
        throw new Error('fora do ar');
      });
      await expect(target.generateContent('oi')).rejects.toBeInstanceOf(AiBudgetError);
      expect(used).toEqual(['gemma-4-31b-it']);
    });
  });
});
