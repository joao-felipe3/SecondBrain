/** Integração da Fase 15B, Fatia 4: painel de carga. */
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { DayPlanService } from '@src/projects/services/planning/day-plan.service';
import { LoadService } from '@src/mirror/services/load.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;
const NOW = new Date('2026-03-31T12:00:00.000Z');

describe('Carga (Fase 15B, Fatia 4)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let load: LoadService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('load');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    load = app.get(LoadService);
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    for (const name of ['pomodoro_sessions', 'effort_logs', 'light_weeks']) {
      await conn.collection(name).deleteMany({});
    }
  });

  /** Uma hora de foco, `ago` dias antes de NOW. */
  const work = (ago: number, extra: object = {}) => {
    const startedAt = new Date(NOW.getTime() - ago * DAY);
    return conn.collection('pomodoro_sessions').insertOne({
      userId: USER,
      taskId: null,
      kind: 'focus',
      plannedSeconds: 3600,
      actualSeconds: 3600,
      completed: true,
      startedAt,
      endedAt: new Date(startedAt.getTime() + 3_600_000),
      ...extra,
    });
  };

  it('com pouco histórico, diz quanto falta e não mostra número', async () => {
    expect(await load.view(USER, NOW)).toMatchObject({ status: 'learning', days: 0, worked: 0 });
    for (const ago of [0, 1, 2, 3]) await work(ago);
    // o dia de hoje, pela metade, não conta
    expect(await load.view(USER, NOW)).toEqual({
      status: 'learning',
      byType: [{ type: null, minutes: 180 }],
      lightWeek: { active: null, offer: null },
      days: 3,
      worked: 3,
      needDays: 28,
      needWorked: 10,
    });
  });

  it('usa o esforço respondido, depois o previsto, e diz quanto foi respondido', async () => {
    for (let ago = 1; ago <= 28; ago += 1) await work(ago);
    await work(5, { kind: 'short-break', startedAt: new Date(NOW.getTime() - 5 * DAY - 7_200_000) });
    await work(3);
    const plain = await load.view(USER, NOW);
    expect(plain).toMatchObject({ status: 'ready', chronic: 30, acute: 30, zone: 'steady', rated: 0 });
    expect(plain.status === 'ready' && plain.weeks).toHaveLength(4);
    expect(plain.status === 'ready' && plain.weeks[0]).toEqual({
      from: '2026-03-24',
      to: '2026-03-30',
      load: 210,
      minutes: 420,
    });
    await conn
      .collection('pomodoro_sessions')
      .updateMany({ kind: 'focus' }, { $set: { taskId: 'escrever' } });
    await conn.collection('effort_logs').insertOne({
      userId: USER,
      taskId: 'escrever',
      type: 'done',
      day: '2026-03-30',
      rpe: 8,
      estimate: 3,
      occurredAt: new Date(NOW.getTime() - DAY),
    });
    expect(await load.view(USER, NOW)).toMatchObject({ chronic: 48, acute: 48, rated: 1 });
  });

  describe('semana leve', () => {
    const later = (days: number) => new Date(NOW.getTime() + days * DAY);
    const plan = (date: string) =>
      app.get(DayPlanService).getPlan({ date, capacityMinutes: 200, userId: USER });

    /** Um mês de uma hora por dia e a última semana com quatro. */
    beforeEach(async () => {
      for (let ago = 1; ago <= 35; ago += 1) await work(ago, ago <= 7 ? { actualSeconds: 14_400 } : {});
    });

    it('é só sugerida; aceita, encolhe o plano dos 7 dias e não mexe nas tarefas', async () => {
      const offered = await load.view(USER, NOW);
      expect(offered.lightWeek).toEqual({
        active: null,
        offer: { reason: 'excess', days: 7, factor: 0.7 },
      });
      expect((await plan('2026-03-31')).capacityMinutes).toBe(200);

      const active = { from: '2026-03-31', to: '2026-04-06', factor: 0.7 };
      expect(await load.chooseLightWeek(USER, 'accept', NOW)).toEqual({ active, offer: null });
      // o segundo toque, no dia seguinte, não estica o período
      expect((await load.chooseLightWeek(USER, 'accept', later(1))).active).toEqual(active);
      expect((await load.view(USER, NOW)).lightWeek).toEqual({ active, offer: null });
      expect(await plan('2026-04-06')).toMatchObject({
        capacityMinutes: 140,
        baseCapacityMinutes: 200,
        lightWeek: active,
      });
      expect((await plan('2026-04-07')).capacityMinutes).toBe(200);
      expect((await load.view(USER, later(7))).lightWeek.active).toBeNull();
    });

    it('encerrada antes, o plano volta na hora e a sugestão não reaparece na mesma semana', async () => {
      await load.chooseLightWeek(USER, 'accept', NOW);
      const none = { active: null, offer: null };
      expect(await load.chooseLightWeek(USER, 'end', NOW)).toEqual(none);
      expect(await plan('2026-04-01')).toMatchObject({ capacityMinutes: 200, lightWeek: null });
      expect((await load.view(USER, NOW)).lightWeek).toEqual(none);
    });

    it('recusada, fica 7 dias sem aparecer e não muda o plano', async () => {
      await load.chooseLightWeek(USER, 'decline', NOW);
      expect((await plan('2026-03-31')).capacityMinutes).toBe(200);
      for (let ago = -6; ago <= 0; ago += 1) await work(ago, { actualSeconds: 28_800 });
      expect((await load.view(USER, later(6))).lightWeek.offer).toBeNull();
      expect((await load.view(USER, later(7))).lightWeek.offer?.reason).toBe('excess');
    });

    it('sem sugestão, não dá para aceitar', async () => {
      await conn.collection('pomodoro_sessions').deleteMany({});
      await expect(load.chooseLightWeek(USER, 'accept', NOW)).rejects.toThrow('não está mais');
    });
  });
});
