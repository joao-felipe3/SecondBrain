import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { effortFacts } from '@src/gamification/rules/effort.util';
import { PomodoroSessionLoggedEvent, TaskCompletedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const MIN = 60_000;
const DAY = '2026-12-21';
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  jest.useRealTimers();
  await h.stop();
});
beforeEach(async () => {
  // só o relógio é simulado: o banco em memória continua com os temporizadores de verdade
  jest.useFakeTimers({ now: new Date(`${DAY}T10:00:00Z`), doNotFake: fakedOnlyDate });
  await h.reset();
});

const fakedOnlyDate = [
  'hrtime',
  'nextTick',
  'performance',
  'queueMicrotask',
  'setImmediate',
  'clearImmediate',
  'setInterval',
  'clearInterval',
  'setTimeout',
  'clearTimeout',
] as const as never;

const pass = (minutes: number) => jest.setSystemTime(Date.now() + minutes * MIN);
const energy = async () => (await h.energy.read(U)).level;

const newTask = (extra: Record<string, unknown> = {}) =>
  h.taskModel.create({
    userId: U,
    name: 'Ler o capítulo',
    difficult: 3,
    pomodorosPlanned: 4,
    themeTag: ['leitura'],
    ...extra,
  });

/** Foco que termina agora, depois de `minutes` minutos. */
const focus = async (taskId: unknown, minutes: number) => {
  const startedAt = new Date();
  pass(minutes);
  const session = {
    taskId: String(taskId),
    kind: 'focus' as const,
    plannedSeconds: minutes * 60,
    actualSeconds: minutes * 60,
    completed: true,
    startedAt,
    endedAt: new Date(),
  };
  const saved = await h.sessionModel.create({ userId: U, ...session });
  await h.listener.onSessionLogged(
    new PomodoroSessionLoggedEvent(U, { id: String(saved._id), ...session }),
  );
};
const complete = async (task: any) => {
  pass(1);
  const event = new TaskCompletedEvent(task);
  await h.listener.onTaskCompleted(event);
  pass(1);
  return event;
};

describe('Energia gasta na conclusão (itens 11 e 17)', () => {
  it('desce pela estimativa do tempo focado hoje, uma vez só', async () => {
    await h.energy.recordManual(U, 60);
    pass(1);
    const task = await newTask();
    await focus(task._id, 60);
    const event = await complete(task);
    // 1 h × RPE 7 × 2
    expect(await energy()).toBe(46);
    await h.listener.onTaskCompleted(event);
    expect(await energy()).toBe(46);
    const { events } = await h.vitalLog.history(U, 'energy', new Date(0));
    expect(events.map((e) => [e.cause, e.delta])).toEqual([
      ['checkin', 0],
      ['effort', -14],
    ]);
  });

  it('a resposta acerta a diferença; trocar a resposta não soma', async () => {
    await h.energy.recordManual(U, 60);
    pass(1);
    const task = await newTask();
    await focus(task._id, 60);
    await complete(task);
    await h.effort.answer(U, String(task._id), 10);
    expect(await energy()).toBe(40);
    await h.effort.answer(U, String(task._id), 2);
    expect(await energy()).toBe(56);
  });

  it('sem foco registrado só a resposta gasta, pelo tempo planejado', async () => {
    const task = await newTask();
    await complete(task);
    expect(await energy()).toBe(60);
    await h.effort.answer(U, String(task._id), 5);
    expect(await energy()).toBe(40);
  });

  it('o que foi feito antes da leitura nova já está nela', async () => {
    const task = await newTask();
    await focus(task._id, 60);
    await complete(task);
    expect(await energy()).toBe(46);
    await h.energy.recordManual(U, 70);
    pass(1);
    await h.effort.answer(U, String(task._id), 10);
    expect(await energy()).toBe(70);
  });

  it('o foco que chega depois da conclusão entra na conta', async () => {
    const task = await newTask();
    await focus(task._id, 30);
    await complete(task);
    expect(await energy()).toBe(53);
    await focus(task._id, 30);
    expect(await energy()).toBe(46);
  });

  it('no dia seguinte a Energia volta à última leitura', async () => {
    await h.energy.recordManual(U, 60);
    pass(1);
    const task = await newTask();
    await focus(task._id, 60);
    await complete(task);
    pass(24 * 60);
    expect(await energy()).toBe(60);
  });

  it('com o jogo pausado nada é gravado nem gasto', async () => {
    h.settings.gamificationPaused = true;
    const task = await newTask();
    await focus(task._id, 60);
    await complete(task);
    expect(await energy()).toBe(60);
    expect(await h.effortModel.countDocuments({})).toBe(0);
  });
});

describe('A pergunta do RPE (item 16)', () => {
  const ask = async (extra: Record<string, unknown> = {}) => {
    const task = await newTask(extra);
    await complete(task);
    return h.effort.ask(U, String(task._id));
  };

  it('pergunta em missões de 25 min ou mais, no máximo 5 por dia', async () => {
    for (let i = 0; i < 5; i += 1) expect(await ask()).toMatchObject({ status: 'ask', estimate: 7 });
    expect(await ask()).toEqual({ status: 'skip' });
    pass(24 * 60);
    expect(await ask()).toMatchObject({ status: 'ask' });
  });

  it('não pergunta de manutenção, de missão curta, já respondida ou com a opção desligada', async () => {
    expect(await ask({ kind: 'upkeep' })).toEqual({ status: 'skip' });
    const short = await newTask();
    await focus(short._id, 10);
    await complete(short);
    expect(await h.effort.ask(U, String(short._id))).toEqual({ status: 'skip' });

    const answered = await newTask();
    await complete(answered);
    await h.effort.answer(U, String(answered._id), 6);
    expect(await h.effort.ask(U, String(answered._id))).toEqual({ status: 'skip' });

    h.settings.rpePromptEnabled = false;
    expect(await ask()).toEqual({ status: 'skip' });
  });

  it('antes de a conclusão ser registrada, pede para tentar de novo', async () => {
    const task = await newTask();
    expect(await h.effort.ask(U, String(task._id))).toEqual({ status: 'pending' });
  });
});

describe('Previsão do dia (itens 11, 18 e 19)', () => {
  it('compara o custo com a Energia e soma a rotina que falta', async () => {
    await h.energy.recordManual(U, 60);
    h.routineCost.mockResolvedValue(12);
    const task = await newTask({ difficult: 2 });
    const id = String(task._id);
    const view = await h.effort.day(U, DAY, [{ id, minutes: 120 }]);
    expect(view.energy).toEqual({ level: 60, estimated: false });
    expect(view.routineCost).toBe(12);
    // a leitura foi às 10h
    expect(h.routineCost).toHaveBeenCalledWith(U, DAY, 600);
    expect(view.tasks[id]).toEqual({ rpe: [5, 5, 5, 5], cost: [20, 20, 20, 20] });
  });

  it('amanhã usa um valor estimado; ontem não compara nada', async () => {
    expect((await h.effort.day(U, '2026-12-22', [])).energy).toEqual({ level: 60, estimated: true });
    expect((await h.effort.day(U, '2026-12-20', [])).energy).toBeNull();
  });

  it('"mais pesada" conta como resposta e sobe a previsão, mais no mesmo período', async () => {
    const task = await newTask({ difficult: 2 });
    const effort = await h.effort.nudge(U, {
      taskId: String(task._id),
      direction: 'heavier',
      minutes: 60,
      atMinute: 9 * 60,
    });
    expect(effort.rpe[1]).toBe(5.5);
    expect(effort.rpe[3]).toBeLessThan(5.5);
    const stored = await h.effort.day(U, DAY, [{ id: String(task._id), minutes: 60 }]);
    expect(stored.tasks[String(task._id)]).toEqual(effort);
  });
});

describe('Dia leve (item 12)', () => {
  const items = [
    { id: 'dificil', facts: effortFacts({ difficult: 3 }), minutes: 60 },
    { id: 'media', facts: effortFacts({ difficult: 2 }), minutes: 60 },
    { id: 'manutencao', facts: effortFacts({ kind: 'upkeep' }), minutes: 30 },
  ];
  const light = () => h.effort.lightDay(U, DAY, h.settings, items);

  it('Sanidade crítica separa as pesadas das leves; dia comum não', async () => {
    expect(await light()).toBeNull();
    await h.ledger.setExtra(U, { sanity: 20 });
    const result = await light();
    expect(result?.reason).toBe('sanity');
    expect([...result!.heavy]).toEqual(['dificil']);
    expect([...result!.light]).toEqual(['manutencao']);
    expect(await h.effort.lightDay(U, '2026-12-22', h.settings, items)).toBeNull();
  });

  it('Survival também, até a pessoa dispensar', async () => {
    const history = ['18', '19', '20'].map((d) => ({ day: `2026-12-${d}`, level: 80 }));
    await h.ledger.setExtra(U, { dayEnergyHistory: history });
    await h.character.setManualEnergy(U, 30);
    expect((await light())?.reason).toBe('survival');
    await h.character.chooseDayMode(U, 'dismiss');
    expect(await light()).toBeNull();
  });

  it('com dívida de manutenção também, até a pessoa pedir para mostrar', async () => {
    for (let d = 14; d <= 21; d += 1) {
      for (const pillar of ['sleep', 'food'] as const)
        await h.durability.recordSignal(U, pillar, 0, 'manual', `2026-12-${d}`);
    }
    // desligada, a dívida não mexe em nada
    expect(await light()).toBeNull();
    h.settings.durabilityEnabled = true;
    const result = await light();
    expect(result?.reason).toBe('debt');
    expect([...result!.heavy]).toEqual(['dificil']);
    h.settings.noiseWarnings = true;
    jest.spyOn(h.ledger, 'count').mockResolvedValue(99);
    expect((await h.character.snapshot(U)).noise).toMatchObject({ warning: false });
    jest.restoreAllMocks();

    await h.durability.showHeavyToday(U);
    expect(await light()).toBeNull();
    // a dívida continua lá, e a escolha vale só hoje
    const state = await h.durability.state(U, h.settings);
    expect(state.debt).not.toBeNull();
    expect(state.holdsHeavy).toBe(false);
    await h.ledger.setExtra(U, { heavyShownDay: '2026-12-20' });
    expect((await light())?.reason).toBe('debt');
    // Sanidade crítica fala primeiro
    await h.ledger.setExtra(U, { sanity: 20 });
    expect((await light())?.reason).toBe('sanity');
  });

  it('o aviso de ruído não empurra missão profunda num dia leve', async () => {
    h.settings.noiseWarnings = true;
    jest.spyOn(h.ledger, 'count').mockResolvedValue(99);
    expect((await h.character.snapshot(U)).noise).toMatchObject({ warning: true });
    await h.ledger.setExtra(U, { sanity: 20 });
    expect((await h.character.snapshot(U)).noise).toMatchObject({ warning: false });
    jest.restoreAllMocks();
  });
});
