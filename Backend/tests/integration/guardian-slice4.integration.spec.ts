/** Integração da Fase 13, Fatia 4: a tela da intenção é do cliente, e o backend registra a escolha. */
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

describe('Guardião do OS, Fatia 4 (Fase 13)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('guardian-s4');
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
      .send({ monitoringEnabled: true, monitoringPaused: false })
      .expect(200);
    // sem isto, os testes dependeriam da hora em que rodam
    await http
      .patch(`/monitoring/${USER}/guardian`)
      .send({ schedule: { mode: 'always' } })
      .expect(200);
  });

  const signal = () =>
    http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'os-guardian',
        dopamineCategory: 'social',
        durationSeconds: 60,
        tzOffsetMinutes: 0,
      })
      .expect(201);
  const rule = async (type: string, name = 'Se eu abrir rede social') => {
    const res = await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name,
        trigger: { type: 'dopamine-source' },
        action: { type, message: 'Ler 1 página' },
        cooldownMinutes: 5,
      })
      .expect(201);
    return (res.body as { _id: string })._id;
  };
  const choose = (body: Record<string, unknown>) =>
    http
      .post(`/monitoring/${USER}/guardian/interventions`)
      .send({ clientEventId: 'e1', occurredAt: new Date().toISOString(), ...body });
  const pending = async () =>
    (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body as unknown[];
  const logs = () => conn.collection('intervention_logs').find({}).toArray();

  it('o sinal não repete no app o que o cliente já mostra', async () => {
    await rule('show-intention');
    await rule('soft-block');
    await signal();
    expect(await logs()).toHaveLength(0);
  });

  it('cada escolha tem o seu estado e nenhuma volta como aviso no app', async () => {
    const ruleId = await rule('show-intention');
    const expected = {
      back: 'accepted',
      snooze: 'snoozed',
      pass: 'bypassed',
      dismiss: 'dismissed',
    };
    for (const choice of Object.keys(expected)) {
      await choose({ ruleId, choice, clientEventId: choice }).expect(201);
    }
    const stored = await logs();
    expect(Object.fromEntries(stored.map((l) => [l.clientEventId, l.status]))).toEqual(expected);
    expect(stored[0]).toMatchObject({
      origin: 'os-guardian',
      title: 'Se eu abrir rede social',
      message: 'Ler 1 página',
      actionType: 'show-intention',
    });
    expect(await pending()).toHaveLength(0);
  });

  it('um reenvio não vira outro registro nem troca a escolha', async () => {
    const ruleId = await rule('show-intention');
    await choose({ ruleId, choice: 'back' }).expect(201);
    await choose({ ruleId, choice: 'pass' }).expect(201);
    expect((await logs()).map((l) => l.status)).toEqual(['accepted']);
  });

  it('"5 minutos e volto" não impede os outros avisos da mesma fonte', async () => {
    await choose({ ruleId: await rule('show-intention'), choice: 'snooze' }).expect(201);
    await rule('gentle-nudge', 'Lembrete');
    await signal();
    expect(await pending()).toHaveLength(1);
  });

  it('recusa escolha desconhecida e regra que não existe', async () => {
    const ruleId = await rule('show-intention');
    await choose({ ruleId, choice: 'hard' }).expect(400);
    await choose({ ruleId: 'x', choice: 'back' }).expect(400);
    await choose({ ruleId: '6b29c9130fbf85351b472edc', choice: 'back' }).expect(404);
  });

  describe('silêncio fora do trabalho e da rotina', () => {
    const setSchedule = (schedule: Record<string, unknown>) =>
      http.patch(`/monitoring/${USER}/guardian`).send({ schedule });
    const windows = async () =>
      (await http.get(`/monitoring/${USER}/guardian/sync?tzOffsetMinutes=180`).expect(200)).body
        .activeWindows as Array<{ startsAt: number; endsAt: number }> | null;
    const covers = (list: Array<{ startsAt: number; endsAt: number }>, at: number) =>
      list.some((w) => at >= w.startsAt && at < w.endsAt);

    it('a sincronização leva as janelas prontas, e "a qualquer hora" vem nula', async () => {
      expect(await windows()).toBeNull();
      await setSchedule({ mode: 'routine' }).expect(200);
      const awake = await windows();
      expect(awake).toHaveLength(3);
      expect(awake![0].endsAt - awake![0].startsAt).toBe(16 * 3_600_000);
    });

    it('fora do horário o tempo conta, mas nenhum aviso sai', async () => {
      await rule('gentle-nudge');
      // meia hora que começa daqui a 2 h, no relógio do teste (tz 0)
      const minute = (h: number) => {
        const at = new Date(Date.now() + h * 3_600_000);
        return at.getUTCHours() * 60 + at.getUTCMinutes();
      };
      const every = [0, 1, 2, 3, 4, 5, 6];
      const custom = { mode: 'custom', daysOfWeek: every };
      await setSchedule({ ...custom, startMinute: minute(2), endMinute: minute(2.5) }).expect(200);
      expect(covers((await windows())!, Date.now())).toBe(false);
      await signal();
      expect(await conn.collection('context_signals').countDocuments()).toBe(1);
      expect(await logs()).toHaveLength(0);

      await setSchedule({ ...custom, startMinute: minute(-1), endMinute: minute(1) }).expect(200);
      await signal();
      expect(await logs()).toHaveLength(1);
    });

    it('recusa horário fora do dia e lista de dias vazia', async () => {
      await setSchedule({ mode: 'custom', startMinute: 1440 }).expect(400);
      await setSchedule({ mode: 'custom', daysOfWeek: [] }).expect(400);
      await setSchedule({ mode: 'nunca' }).expect(400);
    });
  });
});
