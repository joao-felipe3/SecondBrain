/** Encontro das Fases 13 e 14: a distração vista pelo Guardião cobra a Sanidade uma vez, e o bem-estar vem primeiro. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const SEC = 1000;
const settle = () => new Promise((r) => setTimeout(r, 400));

describe('Guardião e vitais juntos (Fases 13 e 14)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('guardian-vitals');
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
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await settle();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false, penaltiesEnabled: true })
      .expect(200);
    await http
      .patch(`/monitoring/${USER}/guardian`)
      .send({ schedule: { mode: 'always' } })
      .expect(200);
  });

  const act = (action: string, body: object = {}) =>
    http.post(`/combat/${action}/${USER}`).send(body).expect(201);
  /** Começa um foco e finge que ele corre há `minutes`, com a última batida agora. */
  const focusFor = async (minutes: number) => {
    await act('start', { taskId: String(new Types.ObjectId()) });
    await patch({ startedAt: ago(minutes * 60), distractionsSettledAt: ago(minutes * 60) });
  };
  const patch = (fields: object) =>
    conn.collection('combat_sessions').updateOne({ userId: USER }, { $set: fields });
  const ago = (seconds: number) => new Date(Date.now() - seconds * SEC);
  /** Uma distração que começou há `startedAgo` segundos e durou `duration`. */
  const distraction = async (startedAgo: number, duration = 90, extra: object = {}) => {
    const res = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'os-guardian',
        dopamineCategory: 'social',
        durationSeconds: duration,
        occurredAt: ago(startedAgo).toISOString(),
        tzOffsetMinutes: 180,
        ...extra,
      })
      .expect(201);
    expect(res.body.recorded).toBe(true);
  };
  const extra = async () =>
    (await conn.collection('character_state').findOne({ userId: USER }))?.extra ?? {};
  const sanity = async () => ((await extra()).sanity as number | undefined) ?? 100;
  const combat = async () => (await http.get(`/combat/state/${USER}`).expect(200)).body;
  /**
   * A sessão salva avisa o combate sem esperar a resposta. O ouvinte dá o golpe crítico e só então
   * encerra o combate, então `IDLE` diz que ele terminou, por mais lenta que esteja a máquina.
   */
  const combatClosed = async () => {
    const deadline = Date.now() + 30 * SEC;
    const sessions = conn.collection('combat_sessions');
    while ((await sessions.findOne({ userId: USER }))?.state !== 'IDLE') {
      if (Date.now() > deadline) throw new Error('o combate não encerrou depois da sessão');
      await new Promise((r) => setTimeout(r, 50));
    }
  };
  const unlock = (...skills: string[]) =>
    conn
      .collection('character_state')
      .updateOne({ userId: USER }, { $set: { 'extra.unlockedSkillIds': skills } }, { upsert: true });

  it('quebra o foco, tira Sanidade uma vez e o painel diz o motivo', async () => {
    await focusFor(10);
    await distraction(100, 90, { clientEventId: 'v1' });
    expect(await sanity()).toBe(95);
    expect((await combat()).state).toBe('INTERRUPTED');

    // a mesma visita continua, e o foco já voltou
    await act('resume');
    await distraction(10, 9, { continuation: true });
    expect(await sanity()).toBe(95);

    const { vitals, pressure } = (await http.get(`/character/${USER}/vitals`).expect(200)).body;
    const reasons = vitals.find((v: { vital: string }) => v.vital === 'sanity').reasons;
    expect(reasons).toEqual([
      expect.objectContaining({ delta: -5, label: 'Distração vista pelo Guardião' }),
    ]);
    expect(pressure).toEqual([expect.objectContaining({ cause: 'distraction', count: 1 })]);
  });

  it('a pessoa registra a mesma distração: antes ou depois do Guardião, cobra só uma', async () => {
    await focusFor(10);
    await distraction(100);
    await act('resume');
    await act('interrupt', { reason: 'other' });
    expect(await sanity()).toBe(95);
    // outra interrupção, já fora da mesma distração, conta normalmente
    await act('resume');
    await act('interrupt', { reason: 'person' });
    expect(await sanity()).toBe(90);

    await act('resume');
    await distraction(100);
    expect(await sanity()).toBe(90);
  });

  it('o Escudo segura a distração, e ela não volta a ser cobrada', async () => {
    await unlock('focus_interruption_shield');
    await focusFor(10);
    await distraction(100);
    expect(await sanity()).toBe(100);
    expect((await combat()).state).not.toBe('INTERRUPTED');
    expect((await combat()).shieldUses).toBe(1);
    // a pessoa registra a mesma, e o Guardião manda outro sinal do mesmo trecho
    await act('interrupt', { reason: 'other' });
    await act('resume');
    await distraction(95, 80);
    expect(await sanity()).toBe(100);
  });

  it('o Escudo já absorveu o registro da pessoa: o sinal atrasado do Guardião não cobra', async () => {
    await unlock('focus_interruption_shield');
    await focusFor(10);
    await act('interrupt', { reason: 'other' });
    await distraction(100);
    expect(await sanity()).toBe(100);
    expect((await combat()).state).not.toBe('INTERRUPTED');
  });

  it('não cobra fora do foco, na pausa, antes do foco, numa olhada rápida nem com o app fechado', async () => {
    await distraction(100);
    await focusFor(1);
    await distraction(200, 190);
    await focusFor(10);
    await distraction(40, 30);
    await act('interrupt', { reason: 'pause' });
    await distraction(90, 80);
    await act('resume');
    await distraction(80, 70);
    await focusFor(10);
    await patch({ lastTickAt: ago(600) });
    await distraction(100);
    expect(await sanity()).toBe(100);
  });

  it('vale fora do horário do Guardião, que só cala os avisos', async () => {
    const tomorrow = (new Date().getUTCDay() + 3) % 7;
    await http
      .patch(`/monitoring/${USER}/guardian`)
      .send({
        schedule: { mode: 'custom', daysOfWeek: [tomorrow], startMinute: 600, endMinute: 660 },
      })
      .expect(200);
    await focusFor(10);
    await distraction(100);
    expect(await sanity()).toBe(95);
    expect((await http.get(`/monitoring/${USER}/interventions`).expect(200)).body).toEqual([]);
  });

  it('o Bloco Maker com distração vista pelo Guardião não ganha o golpe crítico', async () => {
    const maker = async (distracted: boolean) => {
      const taskId = String(new Types.ObjectId());
      await conn.collection('rpg_entities').insertOne({
        userId: USER,
        taskId,
        kind: 'encounter',
        narrativeTitle: 'Goblin',
        monsterType: 'goblin',
        monsterName: 'Goblin',
        maxHp: 1000,
        currentHp: 1000,
        status: 'active',
        gates: { minSessions: 0, minDrills: 0, minDurability: 0 },
      });
      await act('start', { taskId, focusKind: 'maker' });
      const startedAt = ago(3600);
      await patch({ startedAt, distractionsSettledAt: startedAt });
      if (distracted) {
        await distraction(100);
        // registrar a mesma à mão não a apaga
        await act('interrupt', { reason: 'other' });
      }
      await http
        .post(`/pomodoro/sessions/${USER}`)
        .send({
          kind: 'maker',
          taskId,
          plannedSeconds: 3600,
          actualSeconds: 3600,
          completed: true,
          startedAt: startedAt.toISOString(),
          endedAt: new Date().toISOString(),
          interruptions: [],
        })
        .expect(201);
      await combatClosed();
      return conn.collection('critical_strike_logs').countDocuments({ taskId, source: 'maker-clean' });
    };
    expect(await maker(true)).toBe(0);
    expect(await maker(false)).toBe(1);
  });

  it('no Modo Gentil o foco é interrompido sem custar Sanidade', async () => {
    await http.patch(`/settings/${USER}`).send({ gentleMode: true }).expect(200);
    await focusFor(10);
    await distraction(100);
    expect(await sanity()).toBe(100);
  });

  it('pausa ultradiana e Guardião juntos: a pausa aparece primeiro, chegue em que ordem chegar', async () => {
    const rule = () =>
      http
        .post(`/monitoring/${USER}/if-then-rules`)
        .send({
          name: 'Redes no foco',
          cooldownMinutes: 5,
          trigger: { type: 'dopamine-source', dopamineCategory: 'social' },
          action: { type: 'gentle-nudge', message: 'Voltar para a tarefa?' },
        })
        .expect(201);
    const breakDue = () =>
      http
        .post(`/recovery/${USER}/break/due`)
        .send({ stretch: ago(80 * 60).toISOString() })
        .expect(200);
    const types = async () =>
      (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body.map(
        (i: { triggerType: string }) => i.triggerType,
      );
    for (const breakFirst of [true, false]) {
      await conn.collection('intervention_logs').deleteMany({});
      await conn.collection('if_then_rules').deleteMany({});
      await conn.collection('character_state').deleteMany({});
      await rule();
      if (breakFirst) expect((await breakDue()).body.show).toBe(true);
      await distraction(100);
      if (!breakFirst) expect((await breakDue()).body.show).toBe(true);
      expect(await types()).toEqual(['ultradian-break', 'dopamine-source']);
    }
  });

  it('contrato valendo: a Sanidade crítica sugere voltar ao modo Guardião, sem encerrar nada', async () => {
    const contracts = `/monitoring/${USER}/guardian/contracts`;
    const now = Date.now();
    await http
      .post(contracts)
      .send({
        startsAt: new Date(now).toISOString(),
        endsAt: new Date(now + 3_600_000).toISOString(),
        categories: ['social'],
        waitMinutes: 10,
        weeklyExitLimit: 1,
        confirmed: true,
      })
      .expect(201);
    await conn
      .collection('character_state')
      .updateOne({ userId: USER }, { $set: { 'extra.sanity': 27 } }, { upsert: true });
    await focusFor(10);
    await distraction(100);
    await settle();
    const [first] = (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body;
    expect(first.triggerType).toBe('vital-critical');
    expect(first.message).toContain('voltar ao modo Guardião');
    expect((await http.get(contracts).expect(200)).body.open[0].state).toBe('active');
  });
});
