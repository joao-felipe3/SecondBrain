/**
 * Fase 17, itens 16 e 30: avisos com o app fechado. Sobe o `AppModule` contra um MongoDB em memória; o envio ao
 * navegador é simulado.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { AnchorNoticesService } from '@src/closed-app-notices/anchor-notices.service';
import { RunningSessionsService } from '@src/closed-app-notices/running-sessions.service';
import { PushService } from '@src/notifications-push/push.service';
import { AnchorService } from '@src/routine/anchor.service';
import { JobQueue } from '@src/shared/jobs/job-queue.service';
import { DEFAULT_USER_ID as USER } from '@src/shared/user/default-user';

jest.setTimeout(120_000);

const MINUTE = 60_000;
/** Só o relógio é falso: o MongoDB precisa dos temporizadores de verdade. */
const fakedOnlyDate = [
  ...['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'setImmediate', 'clearImmediate'],
  ...['nextTick', 'queueMicrotask', 'hrtime', 'performance'],
] as FakeableAPI[];
const PC = 'navegador-do-pc';
const PHONE = 'navegador-do-celular';
const PC_ENDPOINT = 'https://push.test/pc';

describe('Avisos com o app fechado', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let send: jest.SpyInstance;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('closed-app-notices');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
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
    for (const { name } of await conn.db!.listCollections().toArray()) {
      if (!name.startsWith('system.')) await conn.collection(name).deleteMany({});
    }
    send = jest
      .spyOn(app.get(PushService, { strict: false }), 'sendPush')
      .mockResolvedValue({ sent: 1, deferred: false });
  });
  afterEach(() => jest.restoreAllMocks());

  const titles = () => send.mock.calls.map(([, payload]) => (payload as { title: string }).title);
  const setting = (body: object) => http.patch(`/settings/${USER}`).send(body).expect(200);

  describe('fim do foco e da pausa', () => {
    const focus = { kind: 'focus', secondsLeft: 1500, next: { kind: 'short-break', seconds: 300 } };
    const announce = (body: object, device = PC) =>
      http.put(`/running-sessions/${device}`).send(body).expect(200);
    const sweepAfter = (minutes: number) =>
      app.get(RunningSessionsService).sweep(new Date(Date.now() + minutes * MINUTE));
    const stored = () => conn.collection('running_sessions').find().toArray();

    it('sem a palavra da tela, o servidor avisa o fim do foco e, depois, o da pausa', async () => {
      await announce({ running: focus });
      await sweepAfter(24.9);
      expect(send).not.toHaveBeenCalled();
      await sweepAfter(25.2);
      await sweepAfter(25.3);
      expect(titles()).toEqual(['Pomodoro completo']);
      expect(send.mock.calls[0]).toEqual([
        USER,
        {
          title: 'Pomodoro completo',
          body: 'Hora da pausa.',
          tag: 'pomodoro',
          renotify: true,
          data: { url: '/', stay: true },
        },
        expect.any(Date),
        { chosenTime: true, ttlSeconds: 300, except: undefined },
      ]);
      await sweepAfter(29.9);
      expect(titles()).toHaveLength(1);
      await sweepAfter(30.2);
      expect(titles()).toEqual(['Pomodoro completo', 'Pausa terminada']);
      expect(await stored()).toEqual([]);
    });

    it('com a tela acordada, ela conta o fim, e só os outros aparelhos são avisados', async () => {
      await announce({ running: { ...focus, secondsLeft: 0 } });
      const running = { kind: 'short-break', secondsLeft: 300 };
      await announce({ running, ended: { kind: 'focus', shownOn: PC_ENDPOINT } });
      expect(titles()).toEqual(['Pomodoro completo']);
      expect(send.mock.calls[0][3]).toMatchObject({ except: PC_ENDPOINT });
      await sweepAfter(1);
      expect(titles()).toHaveLength(1);
      expect(await stored()).toMatchObject([{ kind: 'short-break', device: PC }]);
    });

    it('a tela que acorda depois do aviso do servidor não avisa de novo', async () => {
      await announce({ running: { ...focus, secondsLeft: 0 } });
      await sweepAfter(0.1);
      const running = { kind: 'short-break', secondsLeft: 290 };
      await announce({ running, ended: { kind: 'focus', shownOn: PC_ENDPOINT } });
      expect(titles()).toEqual(['Pomodoro completo']);
      await announce({ ended: { kind: 'maker' } });
      expect(titles()).toHaveLength(1);
    });

    it('pausar, pular ou parar cancela o aviso', async () => {
      await announce({ running: focus });
      await announce({ running: null });
      await sweepAfter(26);
      expect(send).not.toHaveBeenCalled();
      expect(await stored()).toEqual([]);
    });

    it('cada navegador tem o próprio cronômetro', async () => {
      await announce({ running: focus });
      await announce({ running: { kind: 'maker', secondsLeft: 3600 } }, PHONE);
      await announce({ running: null }, PHONE);
      await sweepAfter(26);
      expect(titles()).toEqual(['Pomodoro completo']);
    });

    it('com o servidor desligado na hora, sai só o último aviso, e nenhum depois de 10 min', async () => {
      await announce({ running: focus });
      await sweepAfter(31);
      expect(titles()).toEqual(['Pausa terminada']);
      await announce({ running: { kind: 'maker', secondsLeft: 3600 } }, PHONE);
      await sweepAfter(75);
      expect(titles()).toHaveLength(1);
      expect(await stored()).toEqual([]);
    });

    it('dá para desligar nas configurações', async () => {
      await setting({ notifySessionEnd: false });
      await announce({ running: focus });
      await sweepAfter(26);
      expect(send).not.toHaveBeenCalled();
    });

    it('recusa navegador, tipo ou tempo que não valem', async () => {
      await http.put('/running-sessions/x').send({ running: focus }).expect(400);
      const refused = [{ kind: 'nap' }, { secondsLeft: -1 }, { next: { kind: 'focus' } }];
      for (const wrong of refused) {
        await http
          .put(`/running-sessions/${PC}`)
          .send({ running: { ...focus, ...wrong } })
          .expect(400);
      }
      expect(await stored()).toEqual([]);
    });
  });

  describe('âncoras', () => {
    // segunda-feira, num aparelho três horas atrás do UTC
    const DAY = '2026-12-28';
    const local = (clock: string) => new Date(`${DAY}T${clock}:00.000-03:00`);
    /** O relógio chegou aqui: procura e entrega. */
    const at = async (clock: string) => {
      jest.useFakeTimers({ now: local(clock), doNotFake: fakedOnlyDate });
      await app.get(AnchorNoticesService).sweep();
      await app.get(JobQueue, { strict: false }).runDue();
    };
    let blockId: string;
    const attach = async (name: string) => {
      const { body } = await http.post('/tasks').send({ name, pomodorosPlanned: 1 }).expect(201);
      const taskId = body._id as string;
      await http.post(`/anchors/${USER}/attach`).send({ taskId, blockId, day: DAY }).expect(201);
    };

    beforeEach(async () => {
      await setting({ pushNotificationsEnabled: true });
      await conn
        .collection('character_state')
        .updateOne({ userId: USER }, { $set: { tzOffsetMinutes: 180 } }, { upsert: true });
      const lunch = {
        ...{ userId: USER, name: 'Almoço', kind: 'meal', isAnchor: true },
        ...{ daysOfWeek: [1], startMinute: 750, durationMinutes: 60 },
      };
      const { insertedIds } = await conn
        .collection('routine_blocks')
        .insertMany([{ ...lunch }, { ...lunch, name: 'Aula', isAnchor: false }]);
      blockId = String(insertedIds[0]);
    });
    afterEach(() => jest.useRealTimers());

    it('na hora dela, avisa uma vez e diz o que vem depois', async () => {
      await attach('Ler o capítulo 2');
      await attach('Lavar a louça');
      await attach('Responder a Ana');
      const done = { name: 'Lavar a louça' };
      await conn.collection('tasks').updateOne(done, { $set: { isConcluded: true } });
      await at('12:29');
      expect(send).not.toHaveBeenCalled();
      await at('12:31');
      await at('12:35');
      expect(send.mock.calls).toEqual([
        [
          USER,
          {
            title: 'Almoço · 12:30',
            body: 'Depois: Ler o capítulo 2 · Responder a Ana',
            tag: `anchor-${blockId}`,
            data: { url: `/day?anchor=${blockId}` },
            discreet: { body: '2 tarefas esperam por ela.' },
          },
          local('12:31'),
          { chosenTime: true, ttlSeconds: 59 * 60 },
        ],
      ]);
    });

    it('sem tarefa presa, só avisa quem pediu todas', async () => {
      await at('12:31');
      expect(send).not.toHaveBeenCalled();
      await conn.collection('background_jobs').deleteMany({});
      await setting({ notifyAnchors: 'all' });
      await at('12:32');
      expect(send.mock.calls[0][1]).toMatchObject({
        title: 'Almoço · 12:30',
        body: 'Toque para marcar quando acontecer.',
      });
    });

    it.each([
      ['a opção está desligada', () => setting({ notifyAnchors: 'off' })],
      ['os avisos estão desligados', () => setting({ pushNotificationsEnabled: false })],
      [
        'ela já foi respondida',
        () => app.get(AnchorService).complete(USER, { blockId, day: DAY }, local('12:20')),
      ],
      [
        'é dia de ausência',
        () => conn.collection('absences').insertOne({ userId: USER, kind: 'away', from: DAY, to: DAY }),
      ],
      [
        'a hora dela mudou',
        () => conn.collection('routine_blocks').updateMany({}, { $set: { startMinute: 900 } }),
      ],
    ])('não avisa quando %s', async (_, change) => {
      await attach('Ler o capítulo 2');
      await change();
      await at('12:31');
      expect(send).not.toHaveBeenCalled();
    });

    it('confere de novo na entrega, e o servidor que volta tarde não avisa', async () => {
      await attach('Ler o capítulo 2');
      await at('12:41');
      expect(send).not.toHaveBeenCalled();
      jest.useFakeTimers({ now: local('12:31'), doNotFake: fakedOnlyDate });
      await app.get(AnchorNoticesService).sweep();
      await app.get(AnchorService).complete(USER, { blockId, day: DAY }, local('12:31'));
      await app.get(JobQueue, { strict: false }).runDue();
      expect(send).not.toHaveBeenCalled();
    });

    it('sem resposta do serviço de avisos, tenta de novo enquanto ainda serve', async () => {
      await attach('Ler o capítulo 2');
      send.mockResolvedValue({ sent: 0, deferred: false, reason: 'unreachable' });
      await at('12:31');
      await at('12:33');
      await at('12:45');
      expect(send).toHaveBeenCalledTimes(2);
    });
  });
});
