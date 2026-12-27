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
import { RunningSessionsService } from '@src/closed-app-notices/running-sessions.service';
import { PushService } from '@src/notifications-push/push.service';
import { DEFAULT_USER_ID as USER } from '@src/shared/user/default-user';

jest.setTimeout(120_000);

const MINUTE = 60_000;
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
    for (const name of ['running_sessions', 'settings']) await conn.collection(name).deleteMany({});
    send = jest
      .spyOn(app.get(PushService, { strict: false }), 'sendPush')
      .mockResolvedValue({ sent: 1, deferred: false });
  });
  afterEach(() => jest.restoreAllMocks());

  const titles = () => send.mock.calls.map(([, payload]) => (payload as { title: string }).title);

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
      await http.patch(`/settings/${USER}`).send({ notifySessionEnd: false }).expect(200);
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
});
