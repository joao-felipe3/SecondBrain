/**
 * Integração ponta a ponta da Fase 11, Fatia 2:
 * Sobe AppModule completo contra MongoMemoryServer com GeminiExecutorService mockado,
 * validando classificação por IA, confiança/justificativa, feedback do usuário e criação de regra local.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Monitoramento Fatia 2 ponta a ponta (Fase 11)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const mockGenerateContent = jest.fn();

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('monitoring-s2');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent: mockGenerateContent })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    mockGenerateContent.mockReset();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false, monitoringAiMaxPerDay: 20 })
      .expect(200);
  });

  it('classifica sinal via IA, retorna confiança/justificativa e aplica feedback + regra local', async () => {
    mockGenerateContent.mockResolvedValue(
      JSON.stringify({
        classification: 'distracted',
        confidence: 0.87,
        rationale: 'Vídeo no YouTube fora da tarefa ativa.',
      }),
    );

    const createRes = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        text: 'Assistindo tutorial de Rust no https://youtube.com/watch?v=123',
        source: 'manual',
        appOrSite: 'youtube.com',
        tzOffsetMinutes: -180,
      })
      .expect(201);

    expect(createRes.body.recorded).toBe(true);
    expect(createRes.body.signal.classification).toBe('distracted');
    expect(createRes.body.signal.classificationSource).toBe('ai');
    expect(createRes.body.signal.confidence).toBe(0.87);
    expect(createRes.body.signal.rationale).toContain('YouTube');
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);

    const signalId = createRes.body.signal._id;
    const feedbackRes = await http
      .patch(`/monitoring/${USER}/signals/${signalId}/feedback`)
      .send({
        classification: 'productive',
        createRule: true,
        rulePattern: 'youtube.com',
        matchType: 'domain',
        allowAi: false,
      })
      .expect(200);

    expect(feedbackRes.body.signal.classification).toBe('productive');
    expect(feedbackRes.body.signal.classificationSource).toBe('user-corrected');
    expect(feedbackRes.body.signal.confidence).toBe(1);
    expect(feedbackRes.body.createdRule).toMatchObject({
      pattern: 'youtube.com',
      matchType: 'domain',
      allowAi: false,
      forcedLabel: 'productive',
    });

    // Próximo sinal no mesmo domínio usa a regra local e não chama o Gemini
    const nextRes = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        text: 'Assistindo outra aula em youtube.com',
        source: 'manual',
        appOrSite: 'youtube.com',
      })
      .expect(201);

    expect(nextRes.body.signal.classification).toBe('productive');
    expect(nextRes.body.signal.classificationSource).toBe('privacy-rule');
    expect(mockGenerateContent).toHaveBeenCalledTimes(1);

    // Correção com allowAi: false marca allowAiSnapshot: false e não vaza no few-shot para o Gemini
    const privateSig = await http
      .post(`/monitoring/${USER}/signals`)
      .send({ text: 'Anotação sigilosa interna', source: 'manual' })
      .expect(201);
    await http
      .patch(`/monitoring/${USER}/signals/${privateSig.body.signal._id}/feedback`)
      .send({ classification: 'neutral', allowAi: false })
      .expect(200);

    mockGenerateContent.mockClear();
    await http
      .post(`/monitoring/${USER}/signals`)
      .send({ text: 'Estudando capítulo 3 de algoritmos', source: 'manual' })
      .expect(201);
    const promptSent = JSON.stringify(mockGenerateContent.mock.calls[0] ?? []);
    expect(promptSent).not.toContain('Anotação sigilosa interna');
  });
});
