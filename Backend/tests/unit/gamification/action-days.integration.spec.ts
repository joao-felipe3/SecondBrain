import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { SkillTreeService } from '@src/gamification/services/skill-tree.service';
import {
  PomodoroSessionLoggedEvent,
  PomodoroSessionTrackedEvent,
  PomodoroSessionUntrackedEvent,
  TaskCompletedEvent,
} from '@src/shared/events';

jest.setTimeout(90_000);

const U = DEFAULT_GAME_USER_ID;
const DAYS = ['01', '02', '03', '04', '05', '06'].map((d) => `2026-12-${d}`);
const LAST = '2026-12-06';
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
  h.settings.streakFreezesPerMonth = 0;
});

const at = (day: string, hour = 12, minute = 0) =>
  new Date(`${day}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00.000Z`);
const snap = (day: string, hour = 20): Promise<any> => h.character.snapshot(U, {}, at(day, hour));
const complete = (day: string, over: Record<string, unknown> = {}) =>
  h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id: new Types.ObjectId(), difficult: 2, pomodorosPlanned: 1, ...over },
      undefined,
      0,
      at(day, 15),
    ),
  );
const focus = (day: string, minutes: number, over: Record<string, unknown> = {}) =>
  h.listener.onSessionLogged(
    new PomodoroSessionLoggedEvent(U, {
      id: new Types.ObjectId().toString(),
      taskId: 't',
      kind: 'focus',
      plannedSeconds: minutes * 60,
      actualSeconds: minutes * 60,
      completed: true,
      startedAt: at(day, 14),
      endedAt: at(day, 15),
      ...over,
    } as any),
  );
const track = (day: string, id: string) =>
  h.listener.onSessionTracked(
    new PomodoroSessionTrackedEvent(U, {
      id,
      taskId: 't',
      seconds: 7200,
      startedAt: at(day, 9),
      endedAt: at(day, 11),
    } as any),
  );
const losses = () => h.ledgerModel.countDocuments({ kind: 'hp-change' });

describe('o que não cobra vida por prazo vencido (Fase 6, itens 4 e 13)', () => {
  /** Seis dias de trabalho com uma tarefa vencida há muito tempo; devolve quantas perdas houve. */
  const lossesWith = async (task: Record<string, unknown>) => {
    await h.taskModel.collection.insertOne({
      name: 'Atrasada',
      status: 'todo',
      isConcluded: false,
      deadline: at('2026-11-20'),
      ...task,
    });
    for (const day of DAYS) {
      await snap(day, 9);
      await complete(day);
    }
    await snap(LAST);
    return losses();
  };

  const insertProject = async (status: string) => {
    const _id = new Types.ObjectId();
    await h.projectModel.collection.insertOne({ _id, name: 'P', status });
    return _id;
  };

  it('a tarefa vencida no quadro cobra', async () => {
    expect(await lossesWith({})).toBeGreaterThan(0);
  });

  it.each(['parked', 'archived', 'paused'])('a tarefa fora do quadro (%s) não cobra', async (shelf) => {
    expect(await lossesWith({ shelf })).toBe(0);
  });

  it('a tarefa de projeto arquivado não cobra; a de projeto ativo cobra', async () => {
    expect(await lossesWith({ project: await insertProject('archived') })).toBe(0);
    await h.reset();
    expect(await lossesWith({ project: await insertProject('active') })).toBeGreaterThan(0);
  });
});

describe('dia com ação (Fase 6, itens 4, 10, 19 e 20)', () => {
  it('só manutenção mantém a sequência e a vida, sem XP e sem a oferta de vitórias pequenas', async () => {
    for (const day of DAYS) {
      await snap(day, 9);
      await complete(day, { kind: 'upkeep', pillar: 'order' });
    }
    const s = await snap(LAST);
    expect(s.streak).toMatchObject({ current: 6, today: true });
    expect(await losses()).toBe(0);
    expect(s.smallWins.offered).toBe(false);
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(0);
    expect(await h.consistency.metric(U, 'tasks')).toBe(0);
    expect(await h.consistency.metric(U, 'activeDays')).toBe(6);
  });

  it('só trabalho sem cronômetro confirmado também mantém', async () => {
    for (const day of DAYS) {
      await snap(day, 9);
      await track(day, day);
    }
    const s = await snap(LAST);
    expect(s.streak).toMatchObject({ current: 6, today: true });
    expect(await losses()).toBe(0);
    expect(await h.consistency.metric(U, 'activeDays')).toBe(6);
  });

  it('o registro desfeito deixa de contar', async () => {
    await snap(DAYS[0], 9);
    await track(DAYS[0], 'a');
    await track(DAYS[1], 'b');
    await h.listener.onSessionUntracked(new PomodoroSessionUntrackedEvent(U, 'b'));
    expect(await h.ledger.actionDays(U, DAYS[0], LAST)).toEqual([DAYS[0]]);
    expect(await h.ledger.lastActionDayBefore(U, LAST)).toBe(DAYS[0]);
  });

  it('outros bônus (butim, contrato, recuperação) não contam como ação', async () => {
    await h.ledger.record({
      userId: U,
      kind: 'bonus',
      deltas: { xp: 5 },
      idempotencyKey: 'outro',
      dayKey: DAYS[0],
      occurredAt: at(DAYS[0]),
      source: { event: 'recovery' },
    });
    expect(await h.ledger.actionDays(U, DAYS[0], LAST)).toEqual([]);
  });

  it('com o jogo pausado a manutenção não entra no razão', async () => {
    h.settings.gamificationPaused = true;
    await complete(DAYS[0], { kind: 'upkeep' });
    expect(await h.ledgerModel.countDocuments({ kind: 'upkeep-completed' })).toBe(0);
  });
});

describe('provas da árvore de habilidades', () => {
  it('lê o que o jogo grava de verdade: missões profundas, Blocos Maker e dias com ação', async () => {
    await complete(DAYS[0], { difficult: 4 });
    await complete(DAYS[0], { difficult: 1, pomodorosDid: 3 });
    await complete(DAYS[0], { difficult: 1, pomodorosDid: 1 });
    await focus(DAYS[1], 50, { kind: 'maker' });
    await focus(DAYS[2], 50, { kind: 'maker', completed: false });
    await complete(DAYS[3], { kind: 'upkeep', difficult: 5 });
    await track(DAYS[4], 'a');
    const { evidence } = await new SkillTreeService(h.ledger).getSkillTree(U);
    expect(evidence).toEqual({ deepQuests: 2, makerBlocks: 1, activeDays: 5 });
  });
});

describe('contagem das missões (Fase 6, itens 8 e 10)', () => {
  it.each([0, 50])('trabalho profundo conta com o bônus em %i%%', async (bonus) => {
    h.settings.deepFocusBonus = bonus;
    await complete(DAYS[0], { pomodorosDid: 3 });
    await focus(DAYS[0], 45);
    await focus(DAYS[1], 50, { kind: 'maker' });
    // estes não são profundos
    await complete(DAYS[0], { pomodorosDid: 2 });
    await focus(DAYS[2], 25);
    await focus(DAYS[3], 60, { completed: false });
    expect(await h.consistency.metric(U, 'deepWork')).toBe(3);
  });

  it('o Bloco Maker completo conta como foco; o sprint não', async () => {
    await focus(DAYS[0], 25);
    await focus(DAYS[1], 50, { kind: 'maker' });
    await focus(DAYS[2], 10, { kind: 'sprint' });
    expect(await h.consistency.metric(U, 'focus')).toBe(2);
  });

  const easyPaid = async (day: string) =>
    (await h.ledgerModel.find({ kind: 'mission', 'meta.period': day }).lean())
      .map((e) => String(e.meta.missionId))
      .filter((id) => id.startsWith('s-'))
      .sort();

  it('a missão fácil cumprida ontem é paga ao abrir o app no dia seguinte, uma vez', async () => {
    await snap(DAYS[0]);
    await h.consistency.startSmallWins(U, 24, at('2026-12-04', 10));
    await complete('2026-12-04');
    await snap('2026-12-05', 21);
    await snap('2026-12-05', 22);
    expect(await easyPaid('2026-12-04')).toEqual(['s-task-1']);
  });

  it('vale também para quem encerrou o modo ontem, mas não para dias fora do período', async () => {
    await snap(DAYS[0]);
    await h.consistency.startSmallWins(U, 72, at('2026-12-03', 10));
    await h.consistency.stopSmallWins(U, at('2026-12-04', 18));
    await complete('2026-12-04');
    await complete('2026-12-05');
    await snap('2026-12-05');
    await snap('2026-12-06');
    expect(await easyPaid('2026-12-04')).toEqual(['s-task-1']);
    expect(await easyPaid('2026-12-05')).toEqual([]);
  });
});
