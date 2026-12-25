import { Types } from 'mongoose';
import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import {
  AnchorCompletedEvent,
  AnchorSkippedEvent,
  AnchorUndoneEvent,
  TaskCompletedEvent,
} from '@src/shared/events';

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
    // o +5% do Aventureiro arredonda depois do dobro
    expect(Math.abs(combo!.deltas.xp - plain!.deltas.xp * 2)).toBeLessThanOrEqual(1);
    expect(combo!.deltas.coins).toBe(plain!.deltas.coins * 2);
    expect(combo!.modifiers).toContain('anchor-combo');
    expect(combo!.explanation.join(' ')).toContain('Combo X2');
  });

  it('a Âncora Longa estende a janela em 10 minutos', async () => {
    await h.ledger.setExtra(U, { unlockedSkillIds: ['exec_long_anchor'] });
    h.anchors.touch('lunch', DAY, at(12, 0));
    const combo = await complete(at(12, 38), anchored);
    expect(combo!.modifiers).toContain('anchor-combo');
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

  it('compõe Combo X2 (×2) com Durabilidade avariada (×0,5) em sequência (×1 no XP, ×2 nas moedas)', async () => {
    const plain = await complete(at(12, 0));
    await h.reset();

    for (const day of ['2026-12-07', '2026-12-08', '2026-12-09']) {
      await h.durability.recordSignal(U, 'sleep', 30, 'manual', day);
      await h.durability.recordSignal(U, 'food', 30, 'manual', day);
      await h.durability.recordSignal(U, 'order', 30, 'upkeep', day);
    }
    h.settings.durabilityEnabled = true;
    h.anchors.touch('lunch', DAY, at(12, 0));

    const composed = await complete(at(12, 10), anchored);
    expect(composed!.deltas.xp).toBe(plain!.deltas.xp);
    expect(composed!.deltas.coins).toBe(plain!.deltas.coins * 2);
    expect(composed!.modifiers).toEqual(expect.arrayContaining(['anchor-combo', 'durability']));
  });

  it('âncora de refeição registra sinal de Alimentação (100), e outras âncoras não', async () => {
    h.anchors.meals = { ate: 1, skipped: 0 };
    await h.listener.onAnchorCompleted(
      new AnchorCompletedEvent(U, 'lunch', DAY, 'Almoço', at(12, 0), 'meal'),
    );
    await h.listener.onAnchorCompleted(
      new AnchorCompletedEvent(U, 'commute', DAY, 'Chegar em casa', at(18, 0), 'commute'),
    );

    const rows = await h.durabilitySignalModel.find({ userId: U, day: DAY }).lean();
    expect(rows).toHaveLength(1);
    expect(rows[0].pillar).toBe('food');
    expect(rows[0].value).toBe(100);
    expect(rows[0].source).toBe('manual');
  });

  it('a Alimentação do dia é a média das refeições respondidas, e desfazer refaz a conta', async () => {
    const food = async () =>
      (await h.durabilitySignalModel.findOne({ userId: U, day: DAY, pillar: 'food' }).lean())?.value ??
      null;
    h.anchors.meals = { ate: 1, skipped: 0 };
    await h.listener.onAnchorCompleted(
      new AnchorCompletedEvent(U, 'lunch', DAY, 'Almoço', at(12, 0), 'meal'),
    );
    expect(await food()).toBe(100);

    h.anchors.meals = { ate: 1, skipped: 1 };
    await h.listener.onAnchorSkipped(new AnchorSkippedEvent(U, 'dinner', DAY, 'meal'));
    expect(await food()).toBe(65);

    h.anchors.meals = { ate: 0, skipped: 1 };
    await h.listener.onAnchorUndone(new AnchorUndoneEvent(U, 'lunch', DAY, 'meal'));
    expect(await food()).toBe(30);

    h.anchors.meals = { ate: 0, skipped: 0 };
    await h.listener.onAnchorUndone(new AnchorUndoneEvent(U, 'home', DAY, 'commute'));
    expect(await food()).toBe(30);
    await h.listener.onAnchorUndone(new AnchorUndoneEvent(U, 'dinner', DAY, 'meal'));
    expect(await food()).toBeNull();
  });
});
