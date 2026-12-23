import {
  DROPPABLE_ITEMS,
  LOOT_RARITIES,
  deservesLootDrop,
  minRarityFor,
  LOOT_TUNING,
  rollDrop,
} from '@src/gamification/rules/loot-drop.util';

const roll = (seed: string, over: Record<string, unknown> = {}) =>
  rollDrop({ seed, difficulty: 4, milestone: false, ownedItemIds: [], ...over });

describe('deservesLootDrop / minRarityFor', () => {
  it('should reward hard (3+) or milestone tasks only', () => {
    expect(deservesLootDrop(2, false)).toBe(false);
    expect(deservesLootDrop(3, false)).toBe(true);
    expect(deservesLootDrop(null, true)).toBe(true);
    expect(deservesLootDrop(undefined, false)).toBe(false);
  });

  it('should reward a risk mitigation action, starting at uncommon', () => {
    expect(deservesLootDrop(undefined, false, true)).toBe(true);
    expect(deservesLootDrop(1, false, false)).toBe(false);
    expect(minRarityFor(undefined, false)).toBe('incomum');
  });

  it('should raise the guaranteed rarity with the difficulty', () => {
    expect(minRarityFor(3, false)).toBe('incomum');
    expect(minRarityFor(4, false)).toBe('raro');
    expect(minRarityFor(5, false)).toBe('epico');
    expect(minRarityFor(3, true)).toBe('epico');
  });
});

describe('rollDrop', () => {
  it('should be deterministic for the same seed', () => {
    expect(roll('task.completed:a')).toEqual(roll('task.completed:a'));
  });

  it('should never go below the guaranteed rarity', () => {
    for (let i = 0; i < 300; i += 1) {
      const drop = roll(`seed:${i}`, { difficulty: 5 });
      expect(LOOT_RARITIES.indexOf(drop.rarity)).toBeGreaterThanOrEqual(LOOT_RARITIES.indexOf('epico'));
    }
  });

  it('should drop items the player does not own yet, and turn into xp, never coins, once all are owned', () => {
    const all = DROPPABLE_ITEMS.map((i) => i.id);
    let sawItem = false;
    for (let i = 0; i < 300; i += 1) {
      const fresh = roll(`seed:${i}`, { difficulty: 5 });
      if (fresh.kind === 'item') {
        sawItem = true;
        expect(all).toContain(fresh.itemId);
      }
      const owned = roll(`seed:${i}`, { difficulty: 5, ownedItemIds: all });
      expect(owned).toEqual({ rarity: owned.rarity, kind: 'xp', xp: LOOT_TUNING.xp[owned.rarity] });
    }
    expect(sawItem).toBe(true);
  });

  it('should not repeat an owned item', () => {
    for (let i = 0; i < 300; i += 1) {
      const drop = roll(`seed:${i}`, { difficulty: 5, ownedItemIds: ['gato-preto', 'espada-curta'] });
      if (drop.kind === 'item') expect(drop.itemId).toBe('manto-azul');
    }
  });
});
