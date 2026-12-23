import {
  SNAPSHOT_SCHEMA_VERSION,
  buildSnapshot,
  gameStatus,
} from '@src/gamification/rules/character-snapshot.util';
import { RULES_VERSION, xpForLevel } from '@src/gamification/rules/reward-rules.util';
import {
  CORE_DRIVES,
  MOTIVATION_MAP,
  brainSide,
  hatBalance,
  mechanicsWithBrain,
} from '@src/gamification/rules/motivation-map';
import { activeModifiers } from '@src/gamification/rules/active-modifiers';

describe('gameStatus', () => {
  it.each([
    [null, 'active'],
    [{}, 'active'],
    [{ gamificationEnabled: true, gamificationPaused: false }, 'active'],
    [{ gamificationPaused: true }, 'paused'],
    [{ gamificationEnabled: false }, 'disabled'],
    [{ gamificationEnabled: false, gamificationPaused: true }, 'disabled'],
  ])('%j → %s', (settings, expected) => {
    expect(gameStatus(settings as any)).toBe(expected);
  });
});

describe('buildSnapshot', () => {
  it('should be versioned, carry the level progress and reserve the future fields', () => {
    const snap = buildSnapshot(
      'ana',
      {
        xp: xpForLevel(3) + 5,
        coins: 12,
        hp: 80,
        maxHp: 100,
        updatedAt: new Date('2026-12-04T10:00:00Z'),
      },
      { gamificationPaused: true },
    );
    expect(snap).toMatchObject({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      rulesVersion: RULES_VERSION,
      userId: 'ana',
      status: 'paused',
      level: 3,
      xpIntoLevel: 5,
      coins: 12,
      hp: 80,
      maxHp: 100,
      mood: null,
      streak: null,
      achievements: [],
      modifiers: [],
      energy: null,
      sanity: null,
      updatedAt: '2026-12-04T10:00:00.000Z',
    });
  });

  it('versão 3: a Energia é uma barra só, sem `mana`', () => {
    const snap = buildSnapshot('ana', null, null, { energy: 70, sanity: 20 });
    expect(snap).toMatchObject({ schemaVersion: 3, energy: 70, sanity: 20 });
    expect(snap).not.toHaveProperty('mana');
  });

  it('should start a missing state at level 1 with full HP', () => {
    const snap = buildSnapshot('ana', null, null);
    expect(snap).toMatchObject({ level: 1, xp: 0, coins: 0, hp: 100, maxHp: 100, status: 'active' });
    expect(snap.updatedAt).toBeNull();
  });

  it('should keep HP inside 1..max even with a broken state', () => {
    expect(buildSnapshot('a', { hp: 0, maxHp: 100 }, null).hp).toBe(1);
    expect(buildSnapshot('a', { hp: 500, maxHp: 100 }, null).hp).toBe(100);
  });

  it('should pass the wave extras through without letting them override the contract', () => {
    const snap = buildSnapshot('a', null, null, {
      mood: { value: 'productive' },
      modifiers: ['gentle'],
      schemaVersion: 999,
    });
    expect(snap.mood).toEqual({ value: 'productive' });
    expect(snap.modifiers).toEqual(['gentle']);
    expect(snap.schemaVersion).toBe(SNAPSHOT_SCHEMA_VERSION);
  });
});

describe('motivation map', () => {
  it('should map every mechanic to valid core drives, with a way to turn it off', () => {
    const ids = new Set<string>();
    for (const mechanic of MOTIVATION_MAP) {
      expect(ids.has(mechanic.id)).toBe(false);
      ids.add(mechanic.id);
      expect(mechanic.drives.length).toBeGreaterThan(0);
      for (const drive of mechanic.drives) expect(CORE_DRIVES[drive]).toBeDefined();
      expect(mechanic.howToTurnOff.length).toBeGreaterThan(0);
    }
  });

  it('should put White Hat first: more white than black mechanics, and every black one low or medium', () => {
    const balance = hatBalance();
    expect(balance.white).toBeGreaterThan(balance.black * 2);
    for (const mechanic of MOTIVATION_MAP.filter((m) => m.hat === 'black')) {
      expect(['low', 'medium']).toContain(mechanic.intensity);
    }
  });

  it('should place each mechanic on the Octalysis brain side from its drives', () => {
    expect(brainSide([2, 4])).toBe('left');
    expect(brainSide([6])).toBe('left');
    expect(brainSide([3, 7])).toBe('right');
    expect(brainSide([5])).toBe('right');
    expect(brainSide([2, 3])).toBe('both');
    expect(brainSide([1, 8])).toBe('none');
    const withBrain = mechanicsWithBrain();
    expect(withBrain).toHaveLength(MOTIVATION_MAP.length);
    expect(withBrain.every((m) => ['left', 'right', 'both', 'none'].includes(m.brain))).toBe(true);
  });

  it('cobre as mecânicas que vieram depois da Fase 6 e descreve o butim como sorteio', () => {
    const byId = new Map(MOTIVATION_MAP.map((m) => [m.id, m]));
    for (const id of [
      'class',
      'skills',
      'boss-combat',
      'adventure',
      'anchor-combo',
      'rested-xp',
      'day-modes',
      'recovery',
      'durability',
      'roguelite',
      'focus-contract',
      'source-lock',
    ]) {
      expect(byId.has(id)).toBe(true);
    }
    expect(byId.get('loot')).toMatchObject({ hat: 'black', drives: [4, 7] });
    expect(byId.get('deep-focus')?.howToTurnOff).toContain('Bônus do foco profundo');
  });

  it('should count hats of any list', () => {
    expect(hatBalance([])).toEqual({ white: 0, black: 0 });
  });
});

describe('activeModifiers', () => {
  it('should be empty with no settings', () => {
    expect(activeModifiers(null)).toEqual([]);
  });
});
