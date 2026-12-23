/**
 * Integração ponta a ponta da Fase 11, Fatia 3:
 * Valida postponeCount real ao adiar tarefa, disparo e cooldown de regras Se-Então,
 * detecção de sequência de distrações, seleção de tarefa difícil e ciclo snooze/accept/dismiss.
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

describe('Monitoramento Fatia 3 ponta a ponta (Fase 11)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('monitoring-s3');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent: jest.fn().mockResolvedValue('{}') })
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
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false, monitoringAiMaxPerDay: 0 })
      .expect(200);
  });

  it('incrementa postponeCount ao adiar tarefa e dispara regra Se-Então respeitando cooldown', async () => {
    const taskRes = await http
      .post('/tasks')
      .send({
        userId: USER,
        name: 'Escrever capítulo difícil',
        deadline: '2026-12-10T18:00:00.000Z',
        pomodorosPlanned: 3,
        difficult: 4,
        priority: 4,
      })
      .expect(201);
    const taskId = taskRes.body._id;

    // Cria regra Se-Então para >= 2 adiamentos
    const ruleRes = await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name: 'Desbloqueio após adiamentos',
        trigger: { type: 'task-postponed', minPostpones: 2 },
        action: {
          type: 'suggest-5min-sprint',
          message: 'Topa 5 min para destravar esta missão?',
          sprintMinutes: 5,
        },
        cooldownMinutes: 60,
      })
      .expect(201);
    expect(ruleRes.body._id).toBeTruthy();

    // 1º adiamento: postponeCount = 1 (ainda abaixo de minPostpones=2)
    const d1 = await http
      .patch(`/tasks/${taskId}`)
      .send({ deadline: '2026-12-11T18:00:00.000Z' })
      .expect(200);
    expect(d1.body.postponeCount).toBe(1);

    // Pequena espera para listener assíncrono do barramento
    await new Promise((r) => setTimeout(r, 80));
    let pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(0);

    // 2º adiamento: postponeCount = 2 -> dispara intervenção leve!
    const d2 = await http
      .patch(`/tasks/${taskId}`)
      .send({ deadline: '2026-12-12T18:00:00.000Z' })
      .expect(200);
    expect(d2.body.postponeCount).toBe(2);

    await new Promise((r) => setTimeout(r, 120));
    pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(1);
    expect(pending.body[0].suggestedTaskId).toBe(taskId);
    expect(pending.body[0].sprintMinutes).toBe(5);

    const interventionId = pending.body[0]._id;
    // Adiar 1h remove da lista pendente imediata
    await http
      .post(`/monitoring/${USER}/interventions/${interventionId}/snooze`)
      .send({ minutes: 60 })
      .expect(201);

    pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(0);

    // 3º adiamento dentro do cooldown de 60 min não cria nova intervenção
    await http.patch(`/tasks/${taskId}`).send({ deadline: '2026-12-13T18:00:00.000Z' }).expect(200);
    await new Promise((r) => setTimeout(r, 100));
    pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(0);
  });

  it('com a sugestão desligada, os mesmos sinais não criam nada', async () => {
    const patch = { monitoringEnabled: true, mutedSuggestions: ['distraction-streak'] };
    await http.patch(`/settings/${USER}`).send(patch).expect(200);
    for (const appOrSite of ['instagram.com', 'netflix.com']) {
      const signal = { text: 'Vendo vídeos fora de foco', appOrSite };
      await http.post(`/monitoring/${USER}/signals`).send(signal).expect(201);
    }
    const pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(0);
  });

  it('detecta 2 sinais seguidos de distração, cria sugestão leve e permite aceitar/dispensar sem combo-breaker', async () => {
    await http
      .post('/tasks')
      .send({
        userId: USER,
        name: 'Revisar algoritmo crítico',
        deadline: '2026-12-12T18:00:00.000Z',
        pomodorosPlanned: 2,
        difficult: 5,
        priority: 5,
      })
      .expect(201);

    await http
      .post(`/monitoring/${USER}/signals`)
      .send({ text: 'Vendo reels no Instagram', appOrSite: 'instagram.com' })
      .expect(201);

    await http
      .post(`/monitoring/${USER}/signals`)
      .send({ text: 'Assistindo série no Netflix', appOrSite: 'netflix.com' })
      .expect(201);

    const pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(1);
    expect(pending.body[0].triggerType).toBe('distraction-streak');
    expect(pending.body[0].suggestedTaskName).toBe('Revisar algoritmo crítico');

    await http
      .post(`/monitoring/${USER}/interventions/${pending.body[0]._id}/accept`)
      .send({})
      .expect(201);

    const after = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(after.body).toHaveLength(0);
  });

  it('respeita distractionStreakThreshold configurado e dispara time-of-day na janela', async () => {
    await http.patch(`/settings/${USER}`).send({ distractionStreakThreshold: 3 }).expect(200);

    await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'Vendo feed no youtube' })
      .expect(201);
    await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'Vendo meme no reddit' })
      .expect(201);
    const beforeThird = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(beforeThird.body).toHaveLength(0);

    await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'Mais um reel no instagram' })
      .expect(201);
    const afterThird = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(
      afterThird.body.some((i: { triggerType: string }) => i.triggerType === 'distraction-streak'),
    ).toBe(true);

    const now = new Date();
    const hhmm = `${String(now.getUTCHours()).padStart(2, '0')}:${String(now.getUTCMinutes()).padStart(2, '0')}`;
    await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name: 'Check-in da tarde',
        trigger: { type: 'time-of-day', hhmm },
        action: { type: 'quick-checkin', message: 'Como está sua energia agora?' },
        cooldownMinutes: 60,
      })
      .expect(201);

    const withTimeRule = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(withTimeRule.body.some((i: { triggerType: string }) => i.triggerType === 'time-of-day')).toBe(
      true,
    );

    for (const actionType of [
      'suggest-decompose',
      'suggest-upkeep',
      'suggest-small-wins',
      'custom-message',
    ]) {
      const createdRule = await http
        .post(`/monitoring/${USER}/if-then-rules`)
        .send({
          name: `Regra ${actionType}`,
          trigger: { type: 'focus-interrupted' },
          action: { type: actionType, message: `Mensagem ${actionType}` },
          cooldownMinutes: 60,
        })
        .expect(201);
      expect(createdRule.body.action.type).toBe(actionType);
    }
  });
});
