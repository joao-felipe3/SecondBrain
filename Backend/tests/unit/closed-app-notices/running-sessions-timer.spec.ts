import { RunningSessionsService } from '@src/closed-app-notices/running-sessions.service';

interface Doc {
  userId: string;
  device: string;
  dueAt: Date;
}

/** Só as consultas que o serviço faz, em memória: com o relógio do Jest parado, um banco de verdade não responde. */
function fakeModel() {
  const docs: Doc[] = [];
  const lean = (value: unknown) => ({ lean: () => Promise.resolve(value) });
  const indexOf = (where: Partial<Doc>) =>
    docs.findIndex((doc) =>
      Object.entries(where).every(([key, value]) => String(doc[key as keyof Doc]) === String(value)),
    );
  return {
    docs,
    find: ({ dueAt }: { dueAt: { $lte: Date } }) =>
      lean(docs.filter((doc) => doc.dueAt <= dueAt.$lte).map((doc) => ({ ...doc }))),
    findOne: () => ({
      sort: () => ({ select: () => lean([...docs].sort((a, b) => +a.dueAt - +b.dueAt)[0] ?? null) }),
    }),
    findOneAndUpdate: (where: Partial<Doc>, { $set }: { $set: object }, options?: object) => {
      const at = indexOf(where);
      const before = at < 0 ? null : docs[at];
      if (before) docs[at] = { ...before, ...$set };
      else if (options) docs.push({ _id: docs.length + 1, ...where, ...$set } as never);
      return lean(before);
    },
    findOneAndDelete: (where: Partial<Doc>) => {
      const at = indexOf(where);
      return lean(at < 0 ? null : docs.splice(at, 1)[0]);
    },
  };
}

describe('RunningSessionsService: a hora de acordar', () => {
  const before = process.env.BACKGROUND_WORK;
  let service: RunningSessionsService;
  let push: { sendPush: jest.Mock };
  let recovery: { breakDue: jest.Mock };

  const start = (background: string) => {
    process.env.BACKGROUND_WORK = background;
    push = { sendPush: jest.fn().mockResolvedValue({ sent: 1, deferred: false }) };
    const settings = { getSettings: () => Promise.resolve({ notifySessionEnd: true }) };
    recovery = { breakDue: jest.fn().mockResolvedValue({ show: true }) };
    service = new RunningSessionsService(
      // o Bloco Maker não tem botões: a missão e as chaves ficam de fora
      ...([fakeModel(), push, settings, recovery, {}, {}] as unknown as ConstructorParameters<
        typeof RunningSessionsService
      >),
    );
    service.onApplicationBootstrap();
  };
  const announce = (secondsLeft: number, device = 'navegador-1') =>
    service.announce('u', device, { running: { kind: 'maker', secondsLeft } });

  beforeEach(() => jest.useFakeTimers());
  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
    if (before === undefined) delete process.env.BACKGROUND_WORK;
    else process.env.BACKGROUND_WORK = before;
  });

  it('avisa poucos segundos depois do fim, sem esperar a conferência de minuto em minuto', async () => {
    start('1');
    await jest.advanceTimersByTimeAsync(1000);
    await announce(90);
    await announce(20, 'navegador-2');
    await jest.advanceTimersByTimeAsync(20_000);
    expect(push.sendPush).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(5000);
    expect(push.sendPush).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(70_000);
    expect(push.sendPush).toHaveBeenCalledTimes(2);
  });

  it('no meio de um foco longo, pede a pausa na hora dela e depois avisa o fim', async () => {
    start('1');
    const stretch = '2026-12-28T12:00:00.000Z';
    await service.announce('u', 'navegador-1', {
      running: { kind: 'maker', secondsLeft: 300, ultradian: { stretch, seconds: 60 } },
    });
    await jest.advanceTimersByTimeAsync(60_000);
    expect(recovery.breakDue).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(5000);
    expect(recovery.breakDue).toHaveBeenCalledWith('u', stretch);
    expect(push.sendPush).not.toHaveBeenCalled();
    await jest.advanceTimersByTimeAsync(240_000);
    expect(recovery.breakDue).toHaveBeenCalledTimes(1);
    expect(push.sendPush).toHaveBeenCalledTimes(1);
  });

  it('tenta de novo quando o serviço de avisos não responde, e desiste depois', async () => {
    start('1');
    push.sendPush.mockResolvedValue({ sent: 0, deferred: false, reason: 'unreachable' });
    await announce(0);
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(push.sendPush).toHaveBeenCalledTimes(3);
  });

  it('não insiste quando a pessoa silenciou', async () => {
    start('1');
    push.sendPush.mockResolvedValue({ sent: 0, deferred: false, reason: 'silenced' });
    await announce(0);
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(push.sendPush).toHaveBeenCalledTimes(1);
  });

  it('só o servidor de uso confere sozinho', async () => {
    start('0');
    await announce(0);
    await jest.advanceTimersByTimeAsync(10 * 60_000);
    expect(push.sendPush).not.toHaveBeenCalled();
  });
});
