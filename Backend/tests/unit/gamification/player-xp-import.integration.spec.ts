import { Types } from 'mongoose';
import type { XpEntry } from '@src/player/player.schema';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';
import { PomodoroSessionLoggedEvent } from '@src/shared/events';
import { focusSessionKey } from '@src/gamification/listeners/game-events.listener';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const AT = new Date('2026-12-04T15:00:00.000Z');
type OldRow = Pick<XpEntry, 'userId' | 'source' | 'sourceId' | 'amount' | 'label' | 'at'>;
const oldRows = (taskId: string): OldRow[] => [
  { userId: U, source: 'task', sourceId: taskId, amount: 24, label: 'Escrever relatório', at: AT },
  {
    userId: U,
    source: 'pomodoro',
    sourceId: 'focus:2026-12-04T09:00:00.000Z',
    amount: 10,
    label: 'Pomodoro de foco',
    at: AT,
  },
  { userId: 'outra', source: 'task', sourceId: 'x', amount: 50, label: '', at: AT },
];

describe('importar o XP do livro antigo do herói (player_xp)', () => {
  it('only counts in dry run, then imports once with the live keys', async () => {
    const taskId = new Types.ObjectId().toString();
    await h.oldXpModel.create(oldRows(taskId));
    await h.oldCheckinModel.create({ userId: U, mood: 'distracao', at: AT });

    const dry = await h.playerXpImport.run(U);
    expect(dry).toEqual({
      dryRun: true,
      found: 2,
      toImport: 2,
      alreadyCounted: 0,
      xp: 34,
      coins: 7,
      moodImported: true,
    });
    expect(await h.ledgerModel.countDocuments()).toBe(0);

    const real = await h.playerXpImport.run(U, false);
    expect(real).toMatchObject({ dryRun: false, toImport: 2, xp: 34 });
    const entries = await h.ledgerModel.find().sort({ idempotencyKey: 1 }).lean();
    expect(entries.map((e) => e.idempotencyKey).sort()).toEqual(
      [`task.completed:${taskId}`, focusSessionKey(U, 'focus', '2026-12-04T09:00:00.000Z')].sort(),
    );
    const state = await h.ledger.getState(U);
    expect(state.xp).toBe(34);
    expect(state.extra.mood).toMatchObject({ value: 'distracted' });

    // rodar de novo não muda nada
    expect(await h.playerXpImport.run(U, false)).toMatchObject({ toImport: 0, alreadyCounted: 2 });
    expect((await h.ledger.getState(U)).xp).toBe(34);
  });

  it('never pays twice what the game already paid live (same keys)', async () => {
    const taskId = new Types.ObjectId().toString();
    await h.oldXpModel.create(oldRows(taskId));
    await h.listener.onTaskCompleted(
      new TaskCompletedEvent({ _id: taskId, difficult: 2, pomodorosPlanned: 1 }, undefined, 0, AT),
    );
    await h.listener.onSessionLogged(
      new PomodoroSessionLoggedEvent(U, {
        id: 'nova',
        taskId: 't',
        kind: 'focus',
        plannedSeconds: 1500,
        actualSeconds: 1500,
        completed: true,
        startedAt: new Date('2026-12-04T09:00:00.000Z'),
        endedAt: new Date('2026-12-04T09:25:00.000Z'),
      }),
    );
    expect(await h.playerXpImport.run(U, false)).toMatchObject({ toImport: 0, alreadyCounted: 2 });
  });

  it('keeps the current mood when the sheet already has one', async () => {
    await h.oldCheckinModel.create({ userId: U, mood: 'produtivo', at: AT });
    await h.character.checkIn(U, 'neutral', AT);
    const result = await h.playerXpImport.run(U, false);
    expect(result.moodImported).toBe(false);
    expect((await h.ledger.getState(U)).extra.mood).toMatchObject({ value: 'neutral' });
  });

  it('lets the imported focus count for the focus missions and achievements', async () => {
    await h.oldXpModel.create(oldRows(new Types.ObjectId().toString()));
    await h.playerXpImport.run(U, false);
    expect(await h.consistency.metric(U, 'focus')).toBe(1);
  });
});

describe('the same focus session posted twice', () => {
  it('pays once, even with a new id for each post (resend queue)', async () => {
    const session = (id: string) =>
      new PomodoroSessionLoggedEvent(U, {
        id,
        taskId: 't',
        kind: 'focus',
        plannedSeconds: 1500,
        actualSeconds: 1500,
        completed: true,
        startedAt: new Date('2026-12-04T09:00:00.000Z'),
        endedAt: new Date('2026-12-04T09:25:00.000Z'),
      });
    await h.listener.onSessionLogged(session('a'));
    await h.listener.onSessionLogged(session('b'));
    expect(await h.ledgerModel.countDocuments({ kind: 'focus-session' })).toBe(1);
  });
});
