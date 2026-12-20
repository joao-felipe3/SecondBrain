/**
 * Fatia 1 da Fase 12: Arquitetura Cognitiva (Settings + Zeigarnik + Chunking + Dismiss).
 * Sobe o `AppModule` inteiro contra MongoMemoryServer para validar DI e endpoints ponta a ponta.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Fase 12 Fatia 1 (Cognitive + Zeigarnik)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('cognitive-slice1');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
  });

  it('persiste configurações cognitivas (7±2, módulos, visão padrão) respeitando limites', async () => {
    const res = await http
      .patch(`/settings/${USER}`)
      .send({
        cognitiveVisibleLimit: 20, // clamped to 9
        chunkingThreshold: 12,
        defaultTasksView: 'day',
        microCelebrationEnabled: false,
        enabledModules: { woop: false },
      })
      .expect(200);

    expect(res.body.cognitiveVisibleLimit).toBe(9);
    expect(res.body.chunkingThreshold).toBe(12);
    expect(res.body.defaultTasksView).toBe('day');
    expect(res.body.microCelebrationEnabled).toBe(false);
    expect(res.body.enabledModules.woop).toBe(false);
    expect(res.body.enabledModules.brainDump).toBe(true);
  });

  it('retorna pendências Zeigarnik, próximo passo e registra dismiss sem punição', async () => {
    await http
      .post('/tasks')
      .send({
        userId: USER,
        name: 'Tarefa em andamento',
        status: 'doing',
        priority: 3,
        difficult: 2,
        pomodorosPlanned: 2,
        deadline: '2026-12-20T12:00:00.000Z',
      })
      .expect(201);

    const summary = await http.get(`/tasks/${USER}/zeigarnik`).expect(200);
    expect(summary.body.visibleLimit).toBe(7);
    expect(summary.body.zeigarnikItems).toHaveLength(1);
    expect(summary.body.nextStep?.name).toBe('Tarefa em andamento');

    await http
      .post(`/tasks/${USER}/suggestions/zeigarnik-banner/dismiss`)
      .send({ cooldownHours: 12 })
      .expect(201);

    const afterDismiss = await http.get(`/tasks/${USER}/zeigarnik`).expect(200);
    expect(afterDismiss.body.activeDismissedKeys).toContain('zeigarnik-banner');
  });
});
