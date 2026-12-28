/** Integração da Fase 16: nivelamento dinâmico de Flow e correções "foi fácil / foi difícil" (itens 18 e 21). */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import type { FlowLevelingView } from '@src/mirror/services/flow-leveling.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;

describe('Nivelamento dinâmico de Flow (Fase 16, itens 18 e 21)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('flowleveling');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(conn.models).map((model) => model.init()));
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of ['tasks', 'flow_feedback', 'effort_logs', 'settings']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const makeTask = async (name: string, difficult: number, deadlineDays = 2) => {
    const { body } = await http
      .post('/tasks')
      .send({
        name,
        difficult,
        pomodorosPlanned: 2,
        deadline: new Date(Date.now() + deadlineDays * DAY).toISOString(),
      })
      .expect(201);
    return body as { _id: string; name: string };
  };

  it('calibra com correções "foi fácil / foi difícil", reflete no /day-plan, respeita toggle e permite zerar', async () => {
    const initial = (await http.get('/mirror/flow').expect(200)).body as FlowLevelingView;
    expect(initial).toMatchObject({ zone: 'learning', signalCount: 0, enabled: true });

    // valida entrada inválida
    await http.post('/mirror/flow/feedback').send({ taskId: 'invalido', verdict: 'easy' }).expect(400);
    await http
      .post('/mirror/flow/feedback')
      .send({ taskId: '64b000000000000000000001', verdict: 'outro' })
      .expect(400);

    // 5 tarefas marcadas como "foi fácil" (Nv. 2) -> entra na zona `bored` e sugere desafio mais alto
    const created: Array<{ _id: string; name: string }> = [];
    for (let i = 1; i <= 5; i += 1) {
      created.push(await makeTask(`Tarefa rápida ${i}`, 2, 10));
    }
    let lastView!: FlowLevelingView;
    for (const t of created) {
      const { body } = await http
        .post('/mirror/flow/feedback')
        .send({ taskId: t._id, verdict: 'easy' })
        .expect(201);
      lastView = body as FlowLevelingView;
    }
    expect(lastView).toMatchObject({
      zone: 'bored',
      dailyGoalFactor: 1.1,
      counts: { easy: 5, right: 0, hard: 0, totalFeedback: 5 },
    });
    expect(lastView.recentFeedback).toHaveLength(5);

    // No Plano do dia, uma missão Nv. 3 ganha "Desafio na medida" e o plano traz flowHint auditável
    const stretch = await makeTask('Desafio Nv 3', 3, 2);
    const today = new Date().toISOString().slice(0, 10);
    const { body: plan } = await http
      .get(`/day-plan?date=${today}&capacityMinutes=240&tzOffsetMinutes=0&userId=${USER}`)
      .expect(200);
    expect(plan.flowHint).toMatchObject({ zone: 'bored', dailyGoalFactor: 1.1 });
    const entry = (plan.top as Array<{ task: { id: string }; reasons: string[] }>).find(
      (i) => i.task.id === stretch._id,
    );
    expect(entry?.reasons).toContain('Desafio na medida');

    // Desligar `flow-leveling` em mutedSuggestions remove o empurrão na hora
    await http
      .patch(`/settings/${USER}`)
      .send({ mutedSuggestions: ['flow-leveling'] })
      .expect(200);
    const { body: mutedPlan } = await http
      .get(`/day-plan?date=${today}&capacityMinutes=240&tzOffsetMinutes=0&userId=${USER}`)
      .expect(200);
    expect(mutedPlan.flowHint).toBeNull();
    const mutedEntry = (mutedPlan.top as Array<{ task: { id: string }; reasons: string[] }>).find(
      (i) => i.task.id === stretch._id,
    );
    expect(mutedEntry?.reasons).not.toContain('Desafio na medida');

    // Corrigir uma resposta existente atualiza o mesmo dia sem duplicar e zerar volta a `learning`
    const { body: updated } = await http
      .post('/mirror/flow/feedback')
      .send({ taskId: created[0]._id, verdict: 'hard' })
      .expect(201);
    expect(updated.counts).toMatchObject({ easy: 4, hard: 1, totalFeedback: 5 });

    const { body: reset } = await http.delete('/mirror/flow/feedback').expect(200);
    expect(reset).toMatchObject({
      zone: 'learning',
      counts: { easy: 0, right: 0, hard: 0, totalFeedback: 0 },
    });
  });
});
