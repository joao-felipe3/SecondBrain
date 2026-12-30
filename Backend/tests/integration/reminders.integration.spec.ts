/**
 * Fase 17B, item 1: lembrete com data e hora. Sobe o `AppModule` contra um MongoDB em memória; o envio ao navegador é
 * simulado.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { PushService, type SendPushResult } from '@src/notifications-push/push.service';
import { RemindersService } from '@src/reminders/reminders.service';
import { JobQueue } from '@src/shared/jobs/job-queue.service';
import type { TaskRecord } from '@src/tasks/domain/task.types';
import { TaskRepository } from '@src/tasks/repositories/task.repository';

jest.setTimeout(120_000);

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

describe('Lembrete com data e hora', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let reminders: RemindersService;
  let queue: JobQueue;
  let tasks: TaskRepository;
  let send: jest.SpyInstance;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('reminders');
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
    const inner = { strict: false };
    reminders = app.get(RemindersService, inner);
    queue = app.get(JobQueue, inner);
    tasks = app.get(TaskRepository, inner);
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const name of [
      'tasks',
      'task_trash',
      'background_jobs',
      'reminder_keys',
      'character_state',
      'effort_logs',
    ]) {
      await conn.collection(name).deleteMany({});
    }
    send = jest
      .spyOn(app.get(PushService, { strict: false }), 'sendPush')
      .mockResolvedValue({ sent: 1, deferred: false });
  });
  afterEach(() => jest.restoreAllMocks());

  const now = new Date();
  const later = (ms: number) => new Date(now.getTime() + ms);
  const create = async (body: object = {}) =>
    (
      await http
        .post('/tasks')
        .send({ name: 'Ligar para o dentista', pomodorosPlanned: 1, ...body })
        .expect(201)
    ).body as { _id: string };
  const edit = (id: string, body: object) => http.patch(`/tasks/${id}`).send(body).expect(200);
  const read = async (id: string) => (await tasks.findById(id)) as TaskRecord;
  /** O relógio chegou aqui: procura e entrega. */
  const at = async (when: Date) => {
    await reminders.sweep(when);
    return queue.runDue(() => when);
  };
  const lastPayload = () => send.mock.calls.at(-1)![1];
  const keyOf = () => lastPayload().data.reminderKey as string;
  const act = (key: string, action: string) => http.post('/reminders/actions').send({ key, action });

  it('avisa na hora, uma vez, sem mexer no prazo', async () => {
    const remindAt = later(-1000);
    const { _id } = await create({ remindAt, deadline: later(3 * DAY) });
    await at(later(-2000));
    expect(send).not.toHaveBeenCalled();
    await at(now);
    await at(later(HOUR));
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]).toEqual([
      'default-user',
      {
        title: expect.stringMatching(/^Lembrete · \d\d:\d\d$/),
        body: 'Ligar para o dentista',
        tag: `reminder-${_id}`,
        data: { url: `/tasks?taskId=${_id}`, reminderKey: expect.any(String), at: remindAt.getTime() },
        discreet: { body: 'Você marcou um lembrete.' },
      },
      expect.any(Date),
      { chosenTime: true },
    ]);
    const task = await read(_id);
    expect(task.reminder).toMatchObject({ at: remindAt, sent: true, firedAt: expect.any(Date) });
    expect(task.deadline).toEqual(later(3 * DAY));
  });

  it('atrasado, porque o servidor estava desligado, diz de quando era', async () => {
    await create({ remindAt: later(-2 * DAY) });
    await at(now);
    expect(lastPayload().title).toMatch(/^Lembrete atrasado · era \d\d\/\d\d às \d\d:\d\d$/);
  });

  it('mudar, tirar, concluir, apagar ou arquivar cancela', async () => {
    const remindAt = later(-1000);
    const moved = await create({ remindAt });
    await edit(moved._id, { remindAt: later(DAY) });
    const removed = await create({ remindAt });
    await edit(removed._id, { remindAt: null });
    expect((await read(removed._id)).reminder).toBeUndefined();
    const done = await create({ remindAt });
    await http.patch(`/tasks/${done._id}/conclude`).expect(200);
    const gone = await create({ remindAt });
    await http.delete(`/tasks/item/${gone._id}`).expect(200);
    const stored = await create({ remindAt });
    await tasks.update(stored._id, { shelf: 'archived' });

    // o que já estava na fila também confere de novo na hora de sair
    const queued = await create({ remindAt });
    await reminders.sweep(now);
    await edit(queued._id, { remindAt: null });
    await at(now);
    expect(send).not.toHaveBeenCalled();
    expect((await read(stored._id)).reminder).toBeUndefined();
    await at(later(DAY));
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('salvar a ficha com a mesma hora não avisa de novo; a que espera por alguém avisa', async () => {
    const remindAt = later(-1000);
    const { _id } = await create({ remindAt });
    await tasks.update(_id, { shelf: 'waiting', waiting: { for: 'Ana', since: '2026-12-24' } });
    await at(now);
    await edit(_id, { name: 'Outro nome', remindAt });
    await at(now);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('"Adiar" no aviso remarca para daqui a uma hora, e a chave só vale uma vez', async () => {
    const { _id } = await create({ remindAt: later(-1000) });
    await at(now);
    const key = keyOf();
    expect(JSON.stringify(await conn.collection('reminder_keys').find().toArray())).not.toContain(key);
    await act(key, 'snooze').expect(204);
    const { reminder } = await read(_id);
    expect(reminder!.at.getTime() - Date.now()).toBeGreaterThan(HOUR - 60_000);
    expect(reminder).toMatchObject({ chosenAt: later(-1000) });
    expect(reminder!.firedAt).toBeUndefined();
    await act(key, 'done').expect(410);
    expect((await read(_id)).isConcluded).toBe(false);

    await at(later(2 * HOUR));
    expect(send).toHaveBeenCalledTimes(2);
    await act(keyOf(), 'done').expect(204);
    expect((await read(_id)).isConcluded).toBe(true);
  });

  it('"Concluir" no app do celular pergunta o esforço, e a chave dele só dá a nota', async () => {
    const { _id } = await create({ remindAt: later(-1000) });
    await at(now);
    const key = keyOf();
    await http.post('/reminders/effort').send({ key, rpe: 6 }).expect(410);
    const { body } = await act(key, 'done').set('x-ask-effort', '1').expect(200);
    expect(body).toEqual({ rpeKey: expect.any(String) });
    await act(body.rpeKey, 'snooze').expect(410);
    await http.post('/reminders/effort').send({ key: body.rpeKey, rpe: 11 }).expect(400);
    await http.post('/reminders/effort').send({ key: body.rpeKey, rpe: 6 }).expect(204);
    await http.post('/reminders/effort').send({ key: body.rpeKey, rpe: 6 }).expect(410);
    expect(await conn.collection('effort_logs').findOne({ taskId: _id })).toMatchObject({ rpe: 6 });
  });

  it('"Concluir" no aviso, com o checklist aberto, não conclui', async () => {
    const checklist = [{ item: 'Assinar', completed: false, order: 0 }];
    const { _id } = await create({ remindAt: later(-1000), checklist });
    await at(now);
    const { body } = await act(keyOf(), 'done').expect(409);
    expect(body.message).toContain('Checklist incompleto: 0/1');
    expect((await read(_id)).isConcluded).toBe(false);
  });

  it('recusa chave inventada, vencida ou de um aviso remarcado', async () => {
    await act('x'.repeat(43), 'done').expect(410);
    await act('curta', 'done').expect(400);
    await act('x'.repeat(43), 'apagar').expect(400);
    await http
      .post('/reminders/actions')
      .send({ key: { $ne: '' }, action: 'done' })
      .expect(400);

    const { _id } = await create({ remindAt: later(-1000) });
    await at(now);
    await edit(_id, { remindAt: later(DAY) });
    await act(keyOf(), 'done').expect(410);

    const other = await create({ remindAt: later(-1000) });
    await at(now);
    await conn.collection('reminder_keys').updateMany({}, { $set: { expireAt: later(-1) } });
    await act(keyOf(), 'done').expect(410);
    expect((await read(other._id)).isConcluded).toBe(false);
  });

  it('sem aparelho para avisar, não insiste; com falha de rede, tenta de novo', async () => {
    const answer = (reason: SendPushResult['reason']) => ({ sent: 0, deferred: false, reason });
    send.mockResolvedValue(answer('no-subscriptions'));
    const { _id } = await create({ remindAt: later(-1000) });
    await at(now);
    await at(later(HOUR));
    expect(send).toHaveBeenCalledTimes(1);
    const { reminder } = await read(_id);
    expect(reminder).toMatchObject({ firedAt: expect.any(Date) });
    expect(reminder!.sent).toBeUndefined();
    expect(await conn.collection('reminder_keys').countDocuments()).toBe(0);

    send.mockResolvedValueOnce(answer('unreachable')).mockResolvedValue({ sent: 1, deferred: false });
    const second = await create({ remindAt: later(-1000) });
    await at(now);
    expect((await read(second._id)).reminder!.firedAt).toBeUndefined();
    await at(later(2 * 60_000));
    expect((await read(second._id)).reminder).toMatchObject({ sent: true });
  });

  it('adiar pela tela', async () => {
    const { _id } = await create({ remindAt: later(-1000) });
    const { body } = await http.post(`/reminders/${_id}/snooze`).expect(200);
    expect(Date.parse(body.reminder.at)).toBeGreaterThan(Date.now() + HOUR - 60_000);
    const { _id: plain } = await create();
    await http.post(`/reminders/${plain}/snooze`).expect(400);
    await http.post('/reminders/6b2d61c7d721d68cd7c39d38/snooze').expect(404);
  });

  describe('hábito', () => {
    // 11h30 em UTC, com o aparelho três horas atrás: 8h30
    const morning = new Date('2027-01-14T11:30:00.000Z');
    const habit = async (habitReminder: object, day = '2027-01-14') => {
      await conn
        .collection('character_state')
        .updateOne({ userId: 'default-user' }, { $set: { tzOffsetMinutes: 180 } }, { upsert: true });
      return tasks.create({
        name: 'Alongar',
        pomodorosPlanned: 1,
        deadline: new Date(`${day}T15:00:00.000Z`),
        microTaskType: 'habit',
        recurringRule: { frequency: 'daily', interval: 1 },
        isRecurringInstance: true,
        parentRecurringId: '6b2d61c7d721d68cd7c39d38',
        habitReminder: habitReminder as { enabled: boolean },
      });
    };

    it('avisa na hora dele, com os minutos, no dia da ocorrência', async () => {
      await habit({ enabled: true, hour: 8, minute: 30 });
      await at(new Date(morning.getTime() - 60_000));
      expect(send).not.toHaveBeenCalled();
      await at(morning);
      await at(later(0));
      expect(send).toHaveBeenCalledTimes(1);
      expect(lastPayload()).toMatchObject({ title: 'Lembrete · 08:30', body: 'Alongar' });
    });

    it('desligado, de amanhã, pausado ou de um dia que passou, não avisa', async () => {
      await habit({ enabled: false });
      await habit({ enabled: true, hour: 8 }, '2027-01-15');
      await habit({ enabled: true, hour: 8 }, '2027-01-10');
      const paused = await habit({ enabled: true, hour: 8 });
      await tasks.update(paused.id, { shelf: 'paused' });
      await at(morning);
      expect(send).not.toHaveBeenCalled();
    });

    it('adiado, avisa de novo; trocar a hora para mais tarde no mesmo dia também', async () => {
      const { id } = await habit({ enabled: true, hour: 8 });
      await at(morning);
      await reminders.snooze(id, morning);
      await at(new Date(morning.getTime() + HOUR));
      expect(send).toHaveBeenCalledTimes(2);
      await tasks.update(id, { habitReminder: { enabled: true, hour: 20 } });
      await at(new Date('2027-01-14T23:00:00.000Z'));
      expect(send).toHaveBeenCalledTimes(3);
      expect(lastPayload().title).toBe('Lembrete · 20:00');
    });
  });

  it('a próxima de uma repetição leva o lembrete, na hora escolhida e à mesma distância do prazo', async () => {
    const deadline = new Date('2027-03-10T15:00:00.000Z');
    const remindAt = new Date('2027-03-09T12:15:00.000Z');
    const { _id } = await create({ deadline, remindAt, repeat: { mode: 'yearly' } });
    await reminders.snooze(_id, new Date('2027-03-09T12:20:00.000Z'));
    await http.patch(`/tasks/${_id}/conclude`).expect(200);
    const next = await tasks.findOne({ repeatedFrom: _id });
    expect(next).toMatchObject({
      deadline: new Date('2028-03-10T15:00:00.000Z'),
      reminder: { at: new Date('2028-03-09T12:15:00.000Z') },
    });
    expect(Object.keys(next!.reminder!)).toEqual(['at']);
  });
});
