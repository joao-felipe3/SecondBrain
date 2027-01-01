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
import { CommitmentNoticesService } from '@src/closed-app-notices/commitment-notices.service';
import { KitchenNoticesService } from '@src/closed-app-notices/kitchen-notices.service';
import { RunningSessionsService } from '@src/closed-app-notices/running-sessions.service';
import { IfThenRulesService } from '@src/monitoring/services/if-then-rules.service';
import { InterventionEngineService } from '@src/monitoring/services/intervention-engine.service';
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
/** Segunda-feira, num aparelho três horas atrás do UTC. */
const DAY = '2026-12-28';
const local = (clock: string, day = DAY) => new Date(`${day}T${clock}:00.000-03:00`);

describe('Avisos com o app fechado', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let send: jest.SpyInstance;

  beforeAll(async () => {
    // o dia dos testes é fixo: com o relógio de verdade já depois dele, a limpeza de vencidos do MongoDB (a cada
    // 60 s) apagava o cronômetro ou a chave do aviso no meio de um teste
    mongo = await MongoMemoryServer.create({
      instance: { args: ['--setParameter', 'ttlMonitorEnabled=false'] },
    });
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
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  /** O relógio do servidor chega nesta hora. */
  const clockAt = (clock: string, day?: string) =>
    jest.useFakeTimers({ now: local(clock, day), doNotFake: fakedOnlyDate });
  const deliver = () => app.get(JobQueue, { strict: false }).runDue();
  const inBrasilia = () =>
    conn
      .collection('character_state')
      .updateOne({ userId: USER }, { $set: { tzOffsetMinutes: 180 } }, { upsert: true });
  const titles = () => send.mock.calls.map(([, payload]) => (payload as { title: string }).title);
  const setting = (body: object) => http.patch(`/settings/${USER}`).send(body).expect(200);
  /** O `data` do aviso que saiu por último. */
  const lastData = () =>
    (send.mock.calls.at(-1)![1] as { data: Record<string, unknown> & { actionKey: string } }).data;
  /** Um toque num botão do aviso, sem sessão. */
  const tap = (action: string, key = lastData().actionKey) =>
    http.post('/notice-actions').send({ key, action });

  describe('compromissos', () => {
    const dentist = {
      name: 'Dentista',
      date: DAY,
      startMinute: 14 * 60,
      durationMinutes: 60,
      place: 'Rua das Flores, 10',
      noticeMinutes: 60,
    };
    const mark = async (body: object = {}) => {
      clockAt('08:00');
      const { body: saved } = await http
        .post('/commitments')
        .send({ ...dentist, ...body })
        .expect(201);
      return (saved as { id: string }).id;
    };
    const change = (id: string, body: object) => http.patch(`/commitments/${id}`).send(body).expect(200);
    /** Chega a hora: confere quem avisar e entrega. */
    const sweepAt = async (clock: string, day?: string) => {
      clockAt(clock, day);
      await app.get(CommitmentNoticesService).sweep();
      await deliver();
    };
    beforeEach(inBrasilia);

    it('avisa uma vez, na antecedência escolhida, com a hora e o lugar', async () => {
      const id = await mark();
      await sweepAt('12:59');
      expect(send).not.toHaveBeenCalled();
      await sweepAt('13:00');
      await sweepAt('13:01');
      expect(send).toHaveBeenCalledTimes(1);
      const [userId, payload, , options] = send.mock.calls[0];
      expect(userId).toBe(USER);
      expect(payload).toMatchObject({
        title: 'Dentista em 1 h',
        body: '14:00 às 15:00 · Rua das Flores, 10',
        tag: `commitment-${id}`,
        data: { url: `/calendar?dia=${DAY}` },
      });
      expect(JSON.stringify(payload.discreet)).not.toMatch(/Dentista|Flores/);
      expect(options).toEqual({ chosenTime: true, ttlSeconds: 70 * 60 });
    });

    it('sem aviso, apagado ou com o aviso tirado, não sai nada', async () => {
      await mark({ noticeMinutes: null });
      const erased = await mark();
      await http.delete(`/commitments/${erased}`).expect(200);
      const muted = await mark();
      await change(muted, { noticeMinutes: null });
      await sweepAt('13:00');
      expect(send).not.toHaveBeenCalled();
    });

    it('com a hora mudada, avisa de novo na hora nova', async () => {
      const id = await mark();
      await sweepAt('13:00');
      clockAt('13:05');
      await change(id, { startMinute: 16 * 60 });
      await sweepAt('14:59');
      expect(send).toHaveBeenCalledTimes(1);
      await sweepAt('15:00');
      expect(titles()).toEqual(['Dentista em 1 h', 'Dentista em 1 h']);
    });

    it('mudou depois de entrar na fila: o aviso antigo não sai', async () => {
      const id = await mark();
      clockAt('13:00');
      await app.get(CommitmentNoticesService).sweep();
      await change(id, { startMinute: 18 * 60 });
      await deliver();
      expect(send).not.toHaveBeenCalled();
    });

    it('com o servidor desligado na hora, diz quanto falta, e desiste depois que começou', async () => {
      await mark();
      await sweepAt('13:40');
      expect(titles()).toEqual(['Dentista em 20 min']);
      await mark({ name: 'Aula' });
      await sweepAt('14:11');
      expect(titles()).toHaveLength(1);
    });

    it('marcado com a hora do aviso já passada, não avisa na cara de quem marcou', async () => {
      const id = await mark();
      clockAt('13:30');
      await change(id, { note: 'Levar o exame' });
      await sweepAt('13:31');
      expect(send).not.toHaveBeenCalled();
    });

    it('na véspera e na hora, também perto da meia-noite', async () => {
      await mark({ name: 'Voo', date: '2026-12-30', startMinute: 15, noticeMinutes: 1440 });
      await mark({ name: 'Ligação', date: DAY, startMinute: 23 * 60 + 50, noticeMinutes: 0 });
      await sweepAt('23:50');
      expect(titles()).toEqual(['Ligação agora']);
      await sweepAt('00:15', '2026-12-29');
      expect(titles().at(-1)).toBe('Voo amanhã às 00:15');
    });

    it('numa série, avisa em cada dia, menos no que foi apagado', async () => {
      const id = await mark({ name: 'Terapia', repeat: { unit: 'week', every: 1 } });
      await http.delete(`/commitments/${id}?on=2027-01-04&scope=one`).expect(200);
      await sweepAt('13:00');
      await sweepAt('13:00', '2027-01-04');
      await sweepAt('13:00', '2027-01-11');
      expect(send.mock.calls.map(([, { data }]) => data.url)).toEqual([
        `/calendar?dia=${DAY}`,
        '/calendar?dia=2027-01-11',
      ]);
    });

    it('sem conseguir falar com o serviço de avisos, tenta de novo', async () => {
      await mark();
      send.mockResolvedValueOnce({ sent: 0, deferred: false, reason: 'unreachable' });
      await sweepAt('13:00');
      await sweepAt('13:02');
      expect(titles()).toEqual(['Dentista em 1 h', 'Dentista em 58 min']);
    });
  });

  describe('fim do foco e da pausa', () => {
    const focus = { kind: 'focus', secondsLeft: 1500, next: { kind: 'short-break', seconds: 300 } };
    const announce = (body: object, device = PC) =>
      http.put(`/running-sessions/${device}`).send(body).expect(200);
    const sweepAfter = (minutes: number) =>
      app.get(RunningSessionsService).sweep(new Date(Date.now() + minutes * MINUTE));

    it('um aparelho vê o que corre nos outros, e não o que corre nele (item 21)', async () => {
      const phone = 'aparelho-celular';
      const others = async (device: string) =>
        (await http.get(`/running-sessions/${device}/others`).expect(200)).body;

      await announce({ running: { ...focus, onPhone: true } }, phone);
      expect(await others(phone)).toEqual([]);
      const [seen] = await others(PC);
      expect(seen).toMatchObject({ kind: 'focus', onPhone: true });
      expect(seen.secondsLeft).toBeGreaterThan(1490);

      await announce({}, phone);
      expect(await others(PC)).toEqual([]);
    });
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
        { chosenTime: true, duringProtected: true, ttlSeconds: 300, except: undefined },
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

    describe('botões do aviso', () => {
      const newTask = async (name: string) =>
        (await http.post('/tasks').send({ name, pomodorosPlanned: 1 }).expect(201)).body._id as string;
      const isConcluded = async (id: string) =>
        (await http.get(`/tasks/${id}`).expect(200)).body.isConcluded;
      const DONE = { action: 'done', title: 'Concluí' };
      const MORE = { action: 'more10', title: 'Mais 10 min' };

      it('"Concluí" conclui a missão do foco, uma vez; "Mais 10 min" vai só ao navegador do relógio', async () => {
        const taskId = await newTask('Ler o capítulo 2');
        await announce({ running: { ...focus, taskId, endpoint: PC_ENDPOINT } });
        await sweepAfter(25.2);
        const [, payload, , options] = send.mock.calls[0];
        expect(payload).toMatchObject({
          body: 'Hora da pausa. Missão: Ler o capítulo 2',
          discreet: { body: 'Hora da pausa.' },
          data: { buttons: [DONE] },
        });
        expect(options.onDevice).toMatchObject({
          endpoint: PC_ENDPOINT,
          data: { buttons: [DONE, MORE], timer: { kind: 'focus', taskId } },
        });
        const key = lastData().actionKey;
        await tap('done', key).expect(204);
        expect(await isConcluded(taskId)).toBe(true);
        await tap('done', key).expect(410);
      });

      it('com a tela acordada, a missão é a do foco que acabou, e não a pausa que começou', async () => {
        const taskId = await newTask('Lavar a louça');
        await announce({ running: { ...focus, secondsLeft: 0, taskId, endpoint: PC_ENDPOINT } });
        const running = { kind: 'short-break', secondsLeft: 300, endpoint: PC_ENDPOINT };
        await announce({ running, ended: { kind: 'focus' } });
        await tap('done').expect(204);
        expect(await isConcluded(taskId)).toBe(true);
      });

      it('o fim da pausa só oferece mais tempo, e no navegador do relógio', async () => {
        await announce({ running: { kind: 'short-break', secondsLeft: 60, endpoint: PC_ENDPOINT } });
        await sweepAfter(1.2);
        expect(lastData().buttons).toBeUndefined();
        expect(send.mock.calls[0][3].onDevice.data).toMatchObject({
          buttons: [MORE],
          timer: { kind: 'break', taskId: null },
        });
      });

      it('missão já concluída não ganha "Concluí"', async () => {
        const taskId = await newTask('Responder a Ana');
        await announce({ running: { ...focus, taskId } });
        await conn.collection('tasks').updateMany({}, { $set: { isConcluded: true } });
        await sweepAfter(25.2);
        expect(lastData().buttons).toBeUndefined();
        expect(send.mock.calls[0][3].onDevice).toBeUndefined();
      });

      it('recusa chave que não existe e ação que não é botão', async () => {
        await tap('done', 'x'.repeat(43)).expect(410);
        await tap('delete', 'x'.repeat(43)).expect(400);
      });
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

  describe('cozinha (Fase 19, itens 11 e 35)', () => {
    const at = async (clock: string, day?: string) => {
      clockAt(clock, day);
      await app.get(KitchenNoticesService).sweep();
      await deliver();
    };
    const reminder = (id: string, kind: string, title: string, remindMinute: number) => ({
      ...{ id, kind, title, detail: '', remindDate: DAY, remindMinute },
      ...{ targetDate: DAY, status: 'pending' },
    });
    const plan = (...reminders: object[]) =>
      conn
        .collection('kitchen_prep_plans')
        .insertOne({ userId: USER, weekStart: DAY, prepDate: DAY, steps: [], reminders });

    beforeEach(async () => {
      await setting({ pushNotificationsEnabled: true });
      await inBrasilia();
    });

    it('o lembrete da véspera sai na hora dele, uma vez, discreto no modo privado', async () => {
      await plan(reminder('rem_thaw_x', 'thaw', 'Descongelar marmita', 20 * 60));
      await at('19:55');
      expect(send).not.toHaveBeenCalled();
      await at('20:01');
      await at('20:06');
      expect(titles()).toEqual(['Descongelar marmita']);
      expect(send.mock.calls[0]![1]).toMatchObject({
        data: { url: '/market' },
        discreet: { title: 'Cozinha' },
      });
    });

    it('não avisa o que já foi feito, a compra já riscada nem com o aviso desligado', async () => {
      await conn.collection('shopping_lists').insertOne({
        ...{ userId: USER, weekStart: DAY },
        items: [{ checked: true }],
      });
      await plan(
        { ...reminder('rem_thaw_x', 'thaw', 'Descongelar', 600), status: 'done' },
        reminder(`rem_buy_${DAY}`, 'buy_missing', 'Comprar o que falta', 600),
      );
      await at('10:05');
      expect(send).not.toHaveBeenCalled();
      await setting({ notifyKitchen: false });
      await conn.collection('kitchen_prep_plans').deleteMany({});
      await plan(reminder('rem_pack_x', 'pack_meal', 'Separar marmita', 600));
      await at('10:10');
      expect(send).not.toHaveBeenCalled();
    });

    it('o de medidas só sai para quem ligou, sem registro recente, a cada 14 dias', async () => {
      await at('09:05');
      expect(send).not.toHaveBeenCalled();
      await conn
        .collection('health_profiles')
        .insertOne({ userId: USER, measurementRemindersEnabled: true, numberlessMode: false });
      await at('08:55');
      expect(send).not.toHaveBeenCalled();
      await at('09:05');
      await at('09:30', '2027-01-05');
      expect(titles()).toEqual(['Medidas, se quiser']);
      await at('09:05', '2027-01-11');
      expect(send).toHaveBeenCalledTimes(2);
      await conn.collection('body_measurements').insertOne({ userId: USER, date: '2027-01-20' });
      await at('09:05', '2027-01-25');
      expect(send).toHaveBeenCalledTimes(2);
    });
  });

  describe('âncoras', () => {
    /** O relógio chegou aqui: procura e entrega. */
    const at = async (clock: string) => {
      clockAt(clock);
      await app.get(AnchorNoticesService).sweep();
      await deliver();
    };
    let blockId: string;
    const attach = async (name: string) => {
      const { body } = await http.post('/tasks').send({ name, pomodorosPlanned: 1 }).expect(201);
      const taskId = body._id as string;
      await http.post(`/anchors/${USER}/attach`).send({ taskId, blockId, day: DAY }).expect(201);
    };

    beforeEach(async () => {
      await setting({ pushNotificationsEnabled: true });
      await inBrasilia();
      const lunch = {
        ...{ userId: USER, name: 'Almoço', kind: 'meal', isAnchor: true },
        ...{ daysOfWeek: [1], startMinute: 750, durationMinutes: 60 },
      };
      const { insertedIds } = await conn
        .collection('routine_blocks')
        .insertMany([{ ...lunch }, { ...lunch, name: 'Aula', isAnchor: false }]);
      blockId = String(insertedIds[0]);
    });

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
            renotify: true,
            data: {
              url: `/day?anchor=${blockId}`,
              buttons: [
                { action: 'done', title: 'Concluí' },
                { action: 'later', title: 'Mais 10 min' },
              ],
              actionKey: expect.any(String),
            },
            discreet: { body: '2 tarefas esperam por ela.' },
          },
          local('12:31'),
          { chosenTime: true, ttlSeconds: 59 * 60 },
        ],
      ]);
    });

    const lunchStatus = async () => {
      const day = await app.get(AnchorService, { strict: false }).day(USER, DAY, 180, new Date());
      return day.anchors.find((one) => one.blockId === blockId)?.status;
    };

    it('"Concluí" no aviso marca a âncora', async () => {
      await attach('Ler o capítulo 2');
      await at('12:31');
      await tap('done').expect(204);
      expect(await lunchStatus()).toBe('done');
    });

    it('"Mais 10 min" avisa de novo, mesmo passado o atraso tolerado', async () => {
      await attach('Ler o capítulo 2');
      await at('12:39');
      await tap('later').expect(204);
      clockAt('12:48');
      await deliver();
      expect(send).toHaveBeenCalledTimes(1);
      clockAt('12:50');
      await deliver();
      expect(titles()).toEqual(['Almoço · 12:30', 'Almoço · 12:30']);
      expect(await lunchStatus()).toBe('due');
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
      clockAt('12:31');
      await app.get(AnchorNoticesService).sweep();
      await app.get(AnchorService).complete(USER, { blockId, day: DAY }, local('12:31'));
      await deliver();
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

  describe('Vigília, Guardião e pausa do foco', () => {
    const engine = () => app.get(InterventionEngineService, { strict: false });
    const guardianRules = () => app.get(IfThenRulesService, { strict: false });
    const logs = () => conn.collection('intervention_logs').find().sort({ occurredAt: 1 }).toArray();
    /** O evento chega ao ouvinte depois da resposta: espera um pouco e entrega. */
    const settle = async () => {
      await new Promise((done) => setTimeout(done, 150));
      await deliver();
    };
    const rule = (name: string, trigger: object) =>
      http
        .post(`/monitoring/${USER}/if-then-rules`)
        .send({ name, trigger, action: { type: 'custom-message', message: `${name}, com calma.` } })
        .expect(201);
    const atHour = (name: string, hhmm: string) => rule(name, { type: 'time-of-day', hhmm });
    /** O relógio chegou aqui: confere as regras com hora e os adiamentos, e entrega. */
    const at = async (clock: string, day?: string) => {
      clockAt(clock, day);
      await engine().evaluateAllTimeOfDayRules();
      await engine().reopenSnoozed();
      await settle();
    };
    const answer = async (kind: 'snooze' | 'dismiss', body: object = {}) => {
      const { body: open } = await http.get(`/monitoring/${USER}/interventions`).expect(200);
      await http.post(`/monitoring/${USER}/interventions/${open[0]._id}/${kind}`).send(body).expect(201);
    };

    beforeEach(async () => {
      await setting({ monitoringEnabled: true, monitoringPaused: false });
      await inBrasilia();
      clockAt('13:00');
    });

    it('a regra com hora avisa nela, uma vez, e o modo privado não mostra o texto', async () => {
      const { body } = await atHour('Arrumar a mochila', '14:00');
      await at('13:59');
      expect(send).not.toHaveBeenCalled();
      await at('14:01');
      await at('14:02');
      expect(send.mock.calls).toEqual([
        [
          USER,
          {
            title: 'Arrumar a mochila',
            body: 'Arrumar a mochila, com calma.',
            tag: `vigil-${body._id}`,
            renotify: true,
            data: {
              url: '/',
              stay: true,
              card: true,
              buttons: [
                { action: 'done', title: 'Concluí' },
                { action: 'later', title: 'Mais 10 min' },
              ],
              actionKey: expect.any(String),
              at: local('14:01').getTime(),
            },
            discreet: { title: 'Vigília', body: 'Toque para ver no app.' },
          },
          local('14:01'),
          { chosenTime: true, urgent: true, ttlSeconds: 3600 },
        ],
      ]);
    });

    it('uma regra sem resposta não cala a outra, e a de hoje toma o lugar da de ontem', async () => {
      await atHour('Beber água', '14:00');
      await atHour('Arrumar a mochila', '14:30');
      await at('14:01');
      await at('14:31');
      expect(titles()).toEqual(['Beber água', 'Arrumar a mochila']);
      await at('14:01', '2026-12-29');
      expect(titles()).toEqual(['Beber água', 'Arrumar a mochila', 'Beber água']);
      expect((await logs()).map(({ title, status }) => [title, status])).toEqual([
        ['Beber água', 'dismissed'],
        ['Arrumar a mochila', 'pending'],
        ['Beber água', 'pending'],
      ]);
    });

    it('criada depois da hora, ou com o servidor de volta tarde, a regra só aparece no app', async () => {
      await atHour('Beber água', '08:00');
      await at('13:01');
      expect(send).not.toHaveBeenCalled();
      expect(await logs()).toMatchObject([{ title: 'Beber água', status: 'pending' }]);
    });

    it('a distração vista pelo Guardião avisa, mas não no horário de silêncio', async () => {
      await rule('Respire', { type: 'dopamine-source', category: 'social' });
      await guardianRules().evaluateTrigger(USER, 'dopamine-source', { category: 'social' });
      await settle();
      expect(titles()).toEqual(['Respire']);
      expect(send.mock.calls[0][1]).toMatchObject({ tag: 'vigil-dopamine-source' });
      expect(send.mock.calls[0][3]).toEqual({ chosenTime: false, urgent: true, ttlSeconds: 600 });
    });

    it('sem resposta há mais de uma hora, o aviso antigo dá lugar ao novo do mesmo tipo', async () => {
      await rule('Respire', { type: 'dopamine-source', category: 'social' });
      await rule('Feche o vídeo', { type: 'dopamine-source', category: 'short-video' });
      const see = async (category: 'social' | 'short-video') => {
        await guardianRules().evaluateTrigger(USER, 'dopamine-source', { category });
        await settle();
      };
      await see('social');
      clockAt('13:30');
      await see('short-video');
      expect(titles()).toEqual(['Respire']);
      clockAt('14:31');
      await see('short-video');
      expect(titles()).toEqual(['Respire', 'Feche o vídeo']);
      expect((await logs()).map(({ status }) => status)).toEqual(['dismissed', 'pending']);
    });

    it('a cota avisa também fora do computador, sem prometer um cartão no app', async () => {
      const quota = { category: 'social' as const, usedBefore: 1300, used: 1500, quota: 1800 };
      await guardianRules().evaluateQuota(USER, quota);
      await settle();
      expect(send.mock.calls[0][1]).toMatchObject({
        title: expect.stringContaining('perto da cota de hoje'),
        data: { card: false },
        discreet: { title: 'Vigília', body: 'Aviso da cota de hoje.' },
      });
    });

    it('o que responde a um gesto no app não sai dele, a não ser que a pessoa o adie', async () => {
      await rule('Quebrar em partes', { type: 'task-postponed', minPostpones: 2 });
      await guardianRules().evaluateTrigger(USER, 'task-postponed', { postponeCount: 3 });
      await settle();
      expect(await logs()).toHaveLength(1);
      expect(send).not.toHaveBeenCalled();
      await answer('snooze', { minutes: 60 });
      await at('13:59');
      expect(send).not.toHaveBeenCalled();
      await at('14:01');
      await at('14:03');
      expect(titles()).toEqual(['Quebrar em partes']);
      expect(send.mock.calls[0][3]).toMatchObject({ chosenTime: true });
      expect(await logs()).toMatchObject([{ status: 'pending', snoozedUntil: null }]);
    });

    it('um adiamento que venceu há muito tempo só volta no app', async () => {
      await atHour('Beber água', '14:00');
      await at('14:01');
      await answer('snooze', { minutes: 60 });
      await at('16:00');
      expect(titles()).toEqual(['Beber água']);
      expect(await logs()).toMatchObject([{ status: 'snoozed' }]);
      const { body } = await http.get(`/monitoring/${USER}/interventions`).expect(200);
      expect(body).toMatchObject([{ title: 'Beber água' }]);
    });

    it('respondido antes da entrega, não avisa', async () => {
      await atHour('Beber água', '14:00');
      clockAt('14:01');
      await engine().evaluateAllTimeOfDayRules();
      await answer('dismiss');
      await settle();
      expect(send).not.toHaveBeenCalled();
    });

    it.each([
      ['a opção está desligada', { notifyVigil: false }],
      ['a Vigília está desligada', { monitoringEnabled: false }],
      ['a Vigília está em pausa', { monitoringPaused: true }],
    ])('não avisa quando %s', async (_, body) => {
      await atHour('Beber água', '14:00');
      await setting(body);
      await at('14:01');
      expect(await logs()).toHaveLength(1);
      expect(send).not.toHaveBeenCalled();
    });

    it('sem resposta do serviço de avisos, tenta de novo enquanto ainda serve', async () => {
      await atHour('Beber água', '14:00');
      send.mockResolvedValue({ sent: 0, deferred: false, reason: 'unreachable' });
      for (const clock of ['14:01', '14:03', '14:20']) await at(clock);
      expect(send).toHaveBeenCalledTimes(2);
    });

    it('"Concluí" no aviso da regra fecha o cartão, e o segundo toque não vale', async () => {
      await atHour('Arrumar a mochila', '14:00');
      await at('14:01');
      const key = lastData().actionKey;
      await tap('done', key).expect(204);
      expect(await logs()).toMatchObject([{ status: 'accepted' }]);
      await tap('later', key).expect(410);
    });

    it('"Mais 10 min" adia a regra, e ela volta a avisar', async () => {
      await atHour('Arrumar a mochila', '14:00');
      await at('14:01');
      await tap('later').expect(204);
      expect(await logs()).toMatchObject([{ status: 'snoozed' }]);
      await at('14:10');
      expect(send).toHaveBeenCalledTimes(1);
      await at('14:12');
      expect(titles()).toEqual(['Arrumar a mochila', 'Arrumar a mochila']);
    });

    it('respondida no app antes, o botão do aviso não vale mais', async () => {
      await atHour('Arrumar a mochila', '14:00');
      await at('14:01');
      await answer('dismiss');
      await tap('done').expect(410);
    });

    describe('pausa do foco', () => {
      const stretch = local('12:00').toISOString();
      /** Falta uma hora de foco, e a pausa é daqui a `seconds`. */
      const announce = (seconds: number | null) =>
        http
          .put(`/running-sessions/${PC}`)
          .send({
            running: {
              kind: 'maker',
              secondsLeft: 3600,
              ultradian: seconds === null ? null : { stretch, seconds },
            },
          })
          .expect(200);
      const sweepAt = async (clock: string) => {
        clockAt(clock);
        await app.get(RunningSessionsService).sweep();
        await settle();
      };
      const screenAsks = (kind: 'due' | 'answer', body: object = {}) =>
        http
          .post(`/recovery/${USER}/break/${kind}`)
          .send({ stretch, ...body })
          .expect(200);

      it('"Mais 10 min" no aviso adia a pausa', async () => {
        await announce(1200);
        await sweepAt('13:21');
        await tap('later').expect(204);
        expect(await logs()).toMatchObject([{ status: 'snoozed' }]);
      });

      it('com o app fechado, o servidor avisa na hora dela, mesmo sem a Vigília', async () => {
        await setting({ monitoringEnabled: false, notifyVigil: false });
        await announce(1200);
        await sweepAt('13:20');
        expect(send).not.toHaveBeenCalled();
        await sweepAt('13:21');
        await sweepAt('13:22');
        expect(send.mock.calls).toEqual([
          [
            USER,
            {
              title: 'O portal fecha em 5 minutos',
              body: expect.stringContaining('Bom momento para respirar'),
              tag: 'vigil-ultradian-break',
              renotify: true,
              data: {
                url: '/',
                stay: true,
                card: false,
                buttons: [
                  { action: 'pause', title: 'Pausar' },
                  { action: 'later', title: 'Mais 10 min' },
                ],
                actionKey: expect.any(String),
                at: local('13:21').getTime(),
              },
            },
            local('13:21'),
            { chosenTime: true, urgent: true, ttlSeconds: 600 },
          ],
        ]);
        await sweepAt('14:01');
        expect(titles()).toEqual(['O portal fecha em 5 minutos', 'Bloco Maker concluído']);
      });

      it('a tela e o servidor na mesma hora avisam uma vez só', async () => {
        await announce(1200);
        clockAt('13:21');
        await Promise.all([screenAsks('due'), app.get(RunningSessionsService).sweep()]);
        await settle();
        await screenAsks('due');
        await settle();
        expect(titles()).toHaveLength(1);
        expect(await logs()).toHaveLength(1);
      });

      it('adiada, ela volta; deixada passar, não', async () => {
        await announce(1200);
        await sweepAt('13:21');
        await screenAsks('answer', { answer: 'snooze' });
        await announce(600);
        await sweepAt('13:30');
        expect(titles()).toHaveLength(1);
        await sweepAt('13:32');
        expect(titles()).toHaveLength(2);
        await screenAsks('answer', { answer: 'bypass' });
        await announce(600);
        await sweepAt('13:43');
        expect(titles()).toHaveLength(2);
      });

      it.each([
        ['o foco parou antes', () => http.put(`/running-sessions/${PC}`).send({}).expect(200)],
        ['a pausa está desligada', () => setting({ ultradianBreakEnabled: false })],
        ['os avisos do foco estão desligados', () => setting({ notifySessionEnd: false })],
        ['os avisos estão silenciados', () => setting({ silenceNotifications: true })],
        ['a tela já a sugeriu', () => announce(null)],
      ])('não avisa quando %s', async (_, change) => {
        await announce(1200);
        await change();
        await sweepAt('13:21');
        expect(send).not.toHaveBeenCalled();
      });

      it('se o foco já acabou, avisa só o fim', async () => {
        await announce(1200);
        await sweepAt('14:01');
        expect(titles()).toEqual(['Bloco Maker concluído']);
      });
    });
  });
});
