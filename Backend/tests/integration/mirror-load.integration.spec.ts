/** Integração da Fase 15B, Fatia 4: painel de carga. */
import { Test } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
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
    for (const name of ['pomodoro_sessions', 'effort_logs']) await conn.collection(name).deleteMany({});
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
});
