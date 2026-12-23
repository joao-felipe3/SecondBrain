import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { BadRequestException } from '@nestjs/common';
import {
  MAX_QUERY_RESULTS,
  MAX_SESSION_SECONDS,
  PomodoroService,
  sanitizeSession,
} from '@src/pomodoro/pomodoro.service';
import { PomodoroController } from '@src/pomodoro/pomodoro.controller';
import { CreateSessionDto, ListSessionsQueryDto } from '@src/pomodoro/dto/pomodoro.dto';
import { busOver } from '../helpers/event-bus';

const T0 = '2026-12-03T12:00:00.000Z';
const T1 = '2026-12-03T12:25:00.000Z';
const focus = (over: Record<string, unknown> = {}) => ({
  kind: 'focus',
  taskId: 't1',
  plannedSeconds: 1500,
  actualSeconds: 1500,
  completed: true,
  startedAt: T0,
  endedAt: T1,
  ...over,
});

describe('sanitizeSession', () => {
  it('should keep a valid focus session and turn the dates into Date objects', () => {
    expect(sanitizeSession(focus())).toEqual({
      taskId: 't1',
      kind: 'focus',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      switchReason: null,
      intention: null,
      firstTouch: null,
      debrief: null,
      interruptions: [],
      startedAt: new Date(T0),
      endedAt: new Date(T1),
    });
  });

  it('should reject an unknown kind', () => {
    expect(() => sanitizeSession(focus({ kind: 'nap' }))).toThrow('Tipo de sessão inválido.');
    expect(() => sanitizeSession({} as any)).toThrow(BadRequestException);
  });

  it('should require whole seconds in range for both times', () => {
    expect(() => sanitizeSession(focus({ plannedSeconds: 0 }))).toThrow('segundos inteiros');
    expect(() => sanitizeSession(focus({ plannedSeconds: 1.5 }))).toThrow('segundos inteiros');
    expect(() => sanitizeSession(focus({ plannedSeconds: MAX_SESSION_SECONDS + 1 }))).toThrow(
      'segundos inteiros',
    );
    expect(() => sanitizeSession(focus({ actualSeconds: -1 }))).toThrow('segundos inteiros');
    expect(() => sanitizeSession(focus({ actualSeconds: 'x' }))).toThrow('segundos inteiros');
    expect(sanitizeSession(focus({ actualSeconds: 0 })).actualSeconds).toBe(0);
    expect(sanitizeSession(focus({ plannedSeconds: MAX_SESSION_SECONDS })).plannedSeconds).toBe(
      MAX_SESSION_SECONDS,
    );
    expect(sanitizeSession(focus({ actualSeconds: '90' })).actualSeconds).toBe(90);
  });

  it('should reject missing, invalid or backwards dates', () => {
    expect(() => sanitizeSession(focus({ startedAt: undefined }))).toThrow('datas da sessão');
    expect(() => sanitizeSession(focus({ endedAt: 'ontem' }))).toThrow('datas da sessão');
    expect(() => sanitizeSession(focus({ startedAt: T1, endedAt: T0 }))).toThrow('datas da sessão');
    expect(sanitizeSession(focus({ startedAt: T0, endedAt: T0 })).actualSeconds).toBe(1500); // fim igual ao início vale
  });

  it('should need a task for focus and sprint, and ignore the task on breaks', () => {
    expect(() => sanitizeSession(focus({ taskId: undefined }))).toThrow('precisa de uma tarefa');
    expect(() => sanitizeSession(focus({ taskId: '   ' }))).toThrow('precisa de uma tarefa');
    expect(() => sanitizeSession(focus({ kind: 'sprint', taskId: null }))).toThrow(
      'precisa de uma tarefa',
    );
    expect(sanitizeSession(focus({ kind: 'sprint', plannedSeconds: 120 })).kind).toBe('sprint');
    expect(sanitizeSession(focus({ kind: 'short-break' })).taskId).toBeNull();
    expect(sanitizeSession(focus({ kind: 'long-break', taskId: undefined })).taskId).toBeNull();
  });

  it('should cap the task id length', () => {
    expect(sanitizeSession(focus({ taskId: 'x'.repeat(100) })).taskId).toHaveLength(64);
  });

  it('should keep only valid switch reasons, and only on focus and sprint', () => {
    expect(sanitizeSession(focus({ switchReason: 'blocked' })).switchReason).toBe('blocked');
    expect(sanitizeSession(focus({ switchReason: 'real-urgency' })).switchReason).toBe('real-urgency');
    expect(sanitizeSession(focus({ switchReason: 'preguiça' })).switchReason).toBeNull();
    expect(
      sanitizeSession(focus({ kind: 'short-break', switchReason: 'blocked' })).switchReason,
    ).toBeNull();
  });

  it('should treat anything but true as not completed', () => {
    expect(sanitizeSession(focus({ completed: 'true' })).completed).toBe(false);
    expect(sanitizeSession(focus({ completed: 1 })).completed).toBe(false);
    expect(sanitizeSession(focus({ completed: false })).completed).toBe(false);
  });
});

describe('PomodoroService', () => {
  let model: { create: jest.Mock; find: jest.Mock; findOne: jest.Mock };
  let service: PomodoroService;
  let emitter: { emit: jest.Mock };
  const limit = jest.fn();
  const sort = jest.fn();

  beforeEach(() => {
    limit.mockReset().mockResolvedValue([]);
    sort.mockReset().mockReturnValue({ limit });
    model = {
      create: jest.fn().mockImplementation(async (doc) => ({ _id: 's1', ...doc })),
      find: jest.fn().mockReturnValue({ sort }),
      findOne: jest.fn().mockResolvedValue(null),
    };
    emitter = { emit: jest.fn() };
    service = new PomodoroService(model as any, busOver(emitter));
  });

  it('should announce the saved session (pomodoro.session_logged) with its id', async () => {
    await service.create('ana', focus());
    expect(emitter.emit).toHaveBeenCalledTimes(1);
    const [name, event] = emitter.emit.mock.calls[0];
    expect(name).toBe('pomodoro.session_logged');
    expect(event.userId).toBe('ana');
    expect(event.session).toEqual({
      id: 's1',
      taskId: 't1',
      kind: 'focus',
      plannedSeconds: 1500,
      actualSeconds: 1500,
      completed: true,
      startedAt: new Date(T0),
      endedAt: new Date(T1),
      interruptionCount: 0,
    });
  });

  it('should return the saved session when the phone sends it again, without announcing it twice', async () => {
    model.findOne.mockResolvedValue({ _id: 's1' });
    expect(await service.create('ana', focus())).toEqual({ _id: 's1' });
    expect(model.findOne).toHaveBeenCalledWith({
      userId: { $eq: 'ana' },
      taskId: { $eq: 't1' },
      kind: { $eq: 'focus' },
      startedAt: { $eq: new Date(T0) },
      endedAt: { $eq: new Date(T1) },
    });
    expect(model.create).not.toHaveBeenCalled();
    expect(emitter.emit).not.toHaveBeenCalled();
  });

  it('should not announce an invalid session', async () => {
    await expect(service.create('ana', focus({ kind: 'x' }))).rejects.toThrow(BadRequestException);
    expect(emitter.emit).not.toHaveBeenCalled();
  });

  it('should save the sanitized session for the user', async () => {
    await service.create('ana', focus({ extra: 1 }));
    expect(model.create).toHaveBeenCalledWith({ userId: 'ana', ...sanitizeSession(focus()) });
  });

  it('should not save an invalid session', async () => {
    await expect(service.create('ana', focus({ kind: 'x' }))).rejects.toThrow(BadRequestException);
    expect(model.create).not.toHaveBeenCalled();
  });

  it('should list only the user sessions, newest first, up to 500', async () => {
    await service.list('ana');
    expect(model.find).toHaveBeenCalledWith({ userId: 'ana' });
    expect(sort).toHaveBeenCalledWith({ startedAt: -1 });
    expect(limit).toHaveBeenCalledWith(MAX_QUERY_RESULTS);
  });

  it('should filter by date range and task', async () => {
    await service.list('ana', { from: T0, to: T1, taskId: 't1' });
    expect(model.find).toHaveBeenCalledWith({
      userId: 'ana',
      startedAt: { $gte: new Date(T0), $lte: new Date(T1) },
      taskId: 't1',
    });
    await service.list('ana', { from: T0 });
    expect(model.find.mock.calls.at(-1)![0].startedAt).toEqual({ $gte: new Date(T0) });
    await service.list('ana', { to: T1 });
    expect(model.find.mock.calls.at(-1)![0].startedAt).toEqual({ $lte: new Date(T1) });
  });

  it('should reject an invalid date in the filter', () => {
    expect(() => service.list('ana', { from: 'x' })).toThrow('"from"');
    expect(() => service.list('ana', { to: 'x' })).toThrow('"to"');
  });
});

describe('pomodoro DTOs and controller', () => {
  const errorsOf = async (cls: any, plain: object) =>
    (await validate(plainToInstance(cls, plain))).map((e) => e.property).sort();

  it('should accept a valid session body and reject bad fields', async () => {
    expect(await errorsOf(CreateSessionDto, focus())).toEqual([]);
    expect(await errorsOf(CreateSessionDto, focus({ switchReason: 'blocked' }))).toEqual([]);
    expect(
      await errorsOf(CreateSessionDto, focus({ kind: 'x', plannedSeconds: 0, completed: 'sim' })),
    ).toEqual(['completed', 'kind', 'plannedSeconds']);
    expect(
      await errorsOf(CreateSessionDto, focus({ startedAt: 'ontem', switchReason: 'preguiça' })),
    ).toEqual(['startedAt', 'switchReason']);
    expect(await errorsOf(CreateSessionDto, focus({ actualSeconds: MAX_SESSION_SECONDS + 1 }))).toEqual([
      'actualSeconds',
    ]);
  });

  it('should validate the list query', async () => {
    expect(await errorsOf(ListSessionsQueryDto, {})).toEqual([]);
    expect(await errorsOf(ListSessionsQueryDto, { from: T0, to: T1, taskId: 't1' })).toEqual([]);
    expect(await errorsOf(ListSessionsQueryDto, { from: 'x' })).toEqual(['from']);
  });

  it('should pass the user, the body and the query to the service', async () => {
    const svc = { create: jest.fn().mockResolvedValue({}), list: jest.fn().mockResolvedValue([]) };
    const controller = new PomodoroController(svc as any);
    const body = plainToInstance(CreateSessionDto, focus());
    await controller.create('ana', body);
    await controller.list('ana', { from: T0 });
    expect(svc.create).toHaveBeenCalledWith('ana', body);
    expect(svc.list).toHaveBeenCalledWith('ana', { from: T0 });
  });
});
