/** Do teto de gasto ao aviso na tela (Fase 17, Fatia 3), com o `AppModule` inteiro e um MongoDB em memória. */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { AiBudgetService } from '../../src/ai/services/core/ai-budget.service';
import { AiBudgetError } from '../../src/shared/errors';
import { dataChanges } from '../../src/shared/live/change-feed';
import { AlertsService } from '../../src/tasks/services/monitoring';

jest.setTimeout(180_000);

describe('Teto diário de IA no app inteiro', () => {
  const env = { ...process.env };
  let mongo: MongoMemoryServer;
  let app: INestApplication;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('budget');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    process.env.AI_DAILY_BUDGET_USD = '0.01';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('../../src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    process.env = env;
  });

  it('a chamada recusada vira um alerta só, avisado ao vivo', async () => {
    const sources: string[] = [];
    const off = dataChanges.subscribe((change) => sources.push(change.source));
    const budget = app.get(AiBudgetService, { strict: false });
    const song = { model: 'lyria-3-clip-preview' };
    await expect(budget.reserve(song)).rejects.toBeInstanceOf(AiBudgetError);
    await expect(budget.reserve(song)).rejects.toBeInstanceOf(AiBudgetError);

    const alerts = app.get(AlertsService, { strict: false });
    const deadline = Date.now() + 10_000;
    let found = await alerts.listAlerts({ userId: 'default-user' });
    while (found.length === 0 && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      found = await alerts.listAlerts({ userId: 'default-user' });
    }
    off();
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ type: 'info', isRead: false });
    expect(found[0].message).toContain('US$ 0,01');
    expect(sources).toContain('alert');
  });
});
