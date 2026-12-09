import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { TaskCompletedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const DAY = '2026-12-09';
const at = (hours: number, minutes = 0) => new Date(Date.UTC(2026, 11, 9, hours, minutes));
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

const complete = async (when: Date, over: Record<string, unknown> = {}) => {
  const _id = new Types.ObjectId();
  await h.listener.onTaskCompleted(
    new TaskCompletedEvent(
      { _id, name: 'Tarefa', difficult: 3, pomodorosPlanned: 2, ...over },
      undefined,
      0,
      when,
    ),
  );
  return h.ledgerModel.findOne({ idempotencyKey: `task.completed:${_id.toHexString()}` }).lean();
};

const anchored = { anchorBlockId: 'lunch', anchorDay: DAY };

describe('Combo X2 (Fase 9, Fatia 2)', () => {
  it('dobra XP e moedas se a tarefa fecha até 30 min depois da âncora', async () => {
    const plain = await complete(at(12, 0));
    h.anchors.touch('lunch', DAY, at(12, 0));
    const combo = await complete(at(12, 25), anchored);
    expect(plain!.deltas.xp).toBeGreaterThan(0);
    expect(combo!.deltas.xp).toBe(plain!.deltas.xp * 2);
    expect(combo!.deltas.coins).toBe(plain!.deltas.coins * 2);
    expect(combo!.modifiers).toContain('anchor-combo');
    expect(combo!.explanation.join(' ')).toContain('Combo X2');
  });

  it('perder a janela não bloqueia nem pune: a tarefa rende o valor normal', async () => {
    const plain = await complete(at(12, 0));
    h.anchors.touch('lunch', DAY, at(12, 0));
    const late = await complete(at(12, 45), anchored);
    expect(late!.deltas).toMatchObject({
      xp: plain!.deltas.xp,
      coins: plain!.deltas.coins,
      hp: plain!.deltas.hp,
    });
    expect(late!.modifiers ?? []).not.toContain('anchor-combo');
  });

  it('âncora que ninguém tocou, ou tarefa sem âncora, não dá Combo', async () => {
    const untouched = await complete(at(12, 10), anchored);
    expect(untouched!.modifiers ?? []).not.toContain('anchor-combo');
    h.anchors.touch('lunch', DAY, at(12, 0));
    const free = await complete(at(12, 10));
    expect(free!.modifiers ?? []).not.toContain('anchor-combo');
  });

  it('é uma vez por tarefa: concluir o mesmo evento de novo não lança outra vez', async () => {
    h.anchors.touch('lunch', DAY, at(12, 0));
    const _id = new Types.ObjectId();
    const event = new TaskCompletedEvent(
      { _id, name: 'T', difficult: 3, pomodorosPlanned: 2, ...anchored },
      undefined,
      0,
      at(12, 5),
    );
    await h.listener.onTaskCompleted(event);
    await h.listener.onTaskCompleted(event);
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(1);
  });

  it('compõe em sequência com o corte do Modo Gentil: o Combo dobra o ganho, o Gentil só zera perda de vida', async () => {
    h.settings.gentleMode = true;
    h.anchors.touch('lunch', DAY, at(12, 0));
    const combo = await complete(at(12, 5), anchored);
    expect(combo!.modifiers).toEqual(expect.arrayContaining(['anchor-combo']));
    expect(combo!.deltas.xp).toBeGreaterThan(0);
  });

  it('Upkeep ancorado continua sem recompensa, com ou sem Combo', async () => {
    h.anchors.touch('lunch', DAY, at(12, 0));
    await complete(at(12, 5), { ...anchored, kind: 'upkeep', pillar: 'food' });
    expect(await h.ledgerModel.countDocuments({ kind: 'task-completed' })).toBe(0);
  });
});
