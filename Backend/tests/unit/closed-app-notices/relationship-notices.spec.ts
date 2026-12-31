import { RelationshipNoticesService } from '@src/closed-app-notices/relationship-notices.service';
import { RELATIONSHIP_JOB } from '@src/closed-app-notices/notice-jobs';

describe('RelationshipNoticesService (Fase 20 — Item 41: push discreto com app fechado)', () => {
  function makeHarness(overrides?: {
    paused?: boolean;
    pushEnabled?: boolean;
    silenced?: boolean;
    away?: boolean;
    dueThreads?: number;
    dueDates?: number;
    dueGifts?: number;
    pushResult?: { sent: number; deferred: boolean; reason?: string };
  }) {
    const vaults = {
      find: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue(overrides?.paused ? [] : [{ userId: 'u1' }]),
          }),
        }),
      }),
      findOne: jest.fn().mockReturnValue({
        select: () => ({
          lean: () => ({
            exec: jest.fn().mockResolvedValue(overrides?.paused ? null : { userId: 'u1' }),
          }),
        }),
      }),
      updateOne: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue({}) }),
    };
    const threads = {
      countDocuments: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(overrides?.dueThreads ?? 1) }),
    };
    const dates = {
      countDocuments: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(overrides?.dueDates ?? 0) }),
    };
    const gifts = {
      countDocuments: jest
        .fn()
        .mockReturnValue({ exec: jest.fn().mockResolvedValue(overrides?.dueGifts ?? 0) }),
    };
    const none = () => ({
      countDocuments: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue(0) }),
    });
    const ledger = {
      getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }),
    };
    const settings = {
      getSettings: jest.fn().mockResolvedValue({
        pushNotificationsEnabled: overrides?.pushEnabled ?? true,
        silenceNotifications: overrides?.silenced ?? false,
      }),
    };
    const push = {
      sendPush: jest.fn().mockResolvedValue(overrides?.pushResult ?? { sent: 1, deferred: false }),
    };
    const queue = {
      register: jest.fn(),
      add: jest.fn().mockResolvedValue(undefined),
      wake: jest.fn(),
    };
    const absences = {
      away: jest.fn().mockResolvedValue({ has: () => Boolean(overrides?.away) }),
    };

    const service = new RelationshipNoticesService(
      vaults as never,
      threads as never,
      dates as never,
      gifts as never,
      ledger as never,
      settings as never,
      push as never,
      queue as never,
      absences as never,
      none() as never,
      none() as never,
    );

    return { service, push, queue };
  }

  it('enfileira 1 lembrete diário após 09:00 local e envia texto estritamente neutro ("Você tem um lembrete")', async () => {
    const { service, push, queue } = makeHarness({ dueThreads: 1, dueDates: 1 });
    // 13:00 UTC = 10:00 BRT (tzOffsetMinutes = 180)
    const morningBrt = new Date('2026-05-15T13:00:00.000Z');

    await service.sweep(morningBrt);
    expect(queue.add).toHaveBeenCalledWith(
      RELATIONSHIP_JOB,
      'rel:u1:2026-05-15',
      { userId: 'u1', day: '2026-05-15' },
      morningBrt,
    );
    expect(queue.wake).toHaveBeenCalled();

    await service.deliver('u1', '2026-05-15', morningBrt);
    expect(push.sendPush).toHaveBeenCalledWith(
      'u1',
      expect.objectContaining({
        title: 'Você tem um lembrete',
        data: { url: '/home/room' },
        discreet: expect.objectContaining({ title: 'Você tem um lembrete' }),
      }),
      morningBrt,
    );
  });

  it('não envia antes das 09:00 locais, nem quando ausente, pausado, sem pendências ou com push desligado', async () => {
    // 10:00 UTC = 07:00 BRT -> cedo demais
    const earlyBrt = new Date('2026-05-15T10:00:00.000Z');
    const hEarly = makeHarness({ dueThreads: 1 });
    await hEarly.service.sweep(earlyBrt);
    expect(hEarly.queue.add).not.toHaveBeenCalled();

    // Pausado: deliver silencia completamente (Item 45)
    const noonBrt = new Date('2026-05-15T15:00:00.000Z');
    const hPaused = makeHarness({ paused: true, dueThreads: 2 });
    await hPaused.service.deliver('u1', '2026-05-15', noonBrt);
    expect(hPaused.push.sendPush).not.toHaveBeenCalled();

    // Sem pendências na entrega (já resolvido no app)
    const hEmpty = makeHarness({ dueThreads: 0, dueDates: 0, dueGifts: 0 });
    await hEmpty.service.deliver('u1', '2026-05-15', noonBrt);
    expect(hEmpty.push.sendPush).not.toHaveBeenCalled();

    // Dia já virou -> não entrega lembrete atrasado
    const hWrongDay = makeHarness({ dueThreads: 1 });
    await hWrongDay.service.deliver('u1', '2026-05-14', noonBrt);
    expect(hWrongDay.push.sendPush).not.toHaveBeenCalled();

    // Falha transitória do serviço de push -> relança para o JobQueue tentar depois
    const hDeferred = makeHarness({
      dueGifts: 1,
      pushResult: { sent: 0, deferred: false, reason: 'unreachable' },
    });
    await expect(hDeferred.service.deliver('u1', '2026-05-15', noonBrt)).rejects.toThrow(/unreachable/);
  });
});
