import { BadRequestException } from '@nestjs/common';
import { PomodoroService } from '../../../src/pomodoro/pomodoro.service';

describe('PomodoroService (Fatia 2: Critério observável e Deep Work 4h)', () => {
  it('bloqueia Bloco Maker em Quest profunda sem successCriteria com BadRequestException', async () => {
    const model = { find: jest.fn(), create: jest.fn() } as any;
    const tasks = {
      findById: jest.fn().mockResolvedValue({
        id: 't1',
        kind: 'quest',
        difficult: 4,
        pomodorosPlanned: 4,
        successCriteria: undefined,
      }),
      update: jest.fn(),
    } as any;
    const settings = {
      getSettings: jest.fn().mockResolvedValue({
        deepMissionMinDifficulty: 3,
        deepMissionMinPomodoros: 3,
      }),
    } as any;

    const svc = new PomodoroService(model, undefined, tasks, settings);

    await expect(svc.startSession('u1', { kind: 'maker', taskId: 't1' })).rejects.toThrow(
      BadRequestException,
    );
  });

  it('permite Bloco Maker em Quest profunda quando successCriteria é informado e persiste na tarefa', async () => {
    const model = { find: jest.fn(), create: jest.fn() } as any;
    const tasks = {
      findById: jest.fn().mockResolvedValue({
        id: 't1',
        kind: 'quest',
        difficult: 4,
        pomodorosPlanned: 2,
      }),
      update: jest.fn().mockResolvedValue({}),
    } as any;
    const settings = {
      getSettings: jest.fn().mockResolvedValue({
        deepMissionMinDifficulty: 3,
        deepMissionMinPomodoros: 3,
      }),
    } as any;

    const svc = new PomodoroService(model, undefined, tasks, settings);
    const res = await svc.startSession('u1', {
      kind: 'maker',
      taskId: 't1',
      successCriteria: 'Build verde e PR revisado',
    });

    expect(res.allowed).toBe(true);
    expect(res.isDeepQuest).toBe(true);
    expect(res.successCriteria).toBe('Build verde e PR revisado');
    expect(tasks.update).toHaveBeenCalledWith('t1', {
      successCriteria: 'Build verde e PR revisado',
    });
  });

  it('calcula deepWorkToday respeitando tzOffsetMinutes e marco >= 240 min', async () => {
    const lean = jest.fn().mockResolvedValue([
      { kind: 'maker', actualSeconds: 120 * 60, completed: true },
      { kind: 'focus', actualSeconds: 125 * 60, completed: true },
    ]);
    const sort = jest.fn().mockReturnValue({ lean });
    const find = jest.fn().mockReturnValue({ sort });
    const model = { find } as any;

    const svc = new PomodoroService(model);
    const now = new Date('2026-12-18T01:30:00.000Z'); // 22:30 do dia 17 em -03:00 (offset 180)
    const res = await svc.deepWorkToday('u1', 180, now);

    expect(res.dayKey).toBe('2026-12-17');
    expect(res.minutesToday).toBe(245);
    expect(res.targetMinutes).toBe(240);
    expect(res.reachedFourHours).toBe(true);
    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'u1',
        completed: true,
        kind: { $in: ['focus', 'maker'] },
      }),
    );
  });
});
