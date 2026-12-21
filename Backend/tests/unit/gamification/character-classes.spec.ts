import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  ADVENTURER_CLASS,
  GUARDIAN_CLASS,
  MAGE_CLASS,
  ROGUE_CLASS,
  listCharacterClasses,
  resolveCharacterClass,
} from '@src/gamification/rules/character-classes';
import { activeModifiers } from '@src/gamification/rules/active-modifiers';
import { applyModifiers, PENALTY_FLOOR } from '@src/gamification/rules/reward-modifiers';
import { durabilityPenaltyModifier } from '@src/gamification/rules/durability-rules.util';
import { applySanityDelta, clampSanity } from '@src/gamification/rules/sanity-rules.util';
import { NEUTRAL_ENERGY_FALLBACK } from '@src/gamification/services/energy-reader.service';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { startGameHarness, type GameHarness } from './helpers/game-harness';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const NOW = new Date('2026-12-10T15:00:00.000Z');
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

describe('CharacterClass Strategy, Sanity & EnergyReader (Fase 10, Fatia 1)', () => {
  it('resolves all 4 classes and defaults unknown ids to Adventurer', () => {
    expect(listCharacterClasses().map((c) => c.id)).toEqual(['adventurer', 'mage', 'rogue', 'guardian']);
    expect(resolveCharacterClass('mage')).toBe(MAGE_CLASS);
    expect(resolveCharacterClass('rogue')).toBe(ROGUE_CLASS);
    expect(resolveCharacterClass('guardian')).toBe(GUARDIAN_CLASS);
    expect(resolveCharacterClass('unknown')).toBe(ADVENTURER_CLASS);
  });

  it('applies class modifiers via activeModifiers and respects PENALTY_FLOOR', () => {
    const mods = activeModifiers(
      { deepFocusBonus: 0, durabilityEnabled: true },
      { characterClass: 'mage', durability: 30 },
    );
    const result = applyModifiers(
      { xp: 100, coins: 20, hp: 0, explanation: [] },
      {
        source: 'task-completed',
        dayKey: '2026-12-10',
        seed: 'c1',
        facts: { taskKind: 'quest', difficulty: 4, pomodorosPlanned: 3 },
      },
      [...mods, durabilityPenaltyModifier()],
    );

    // Mago: 100 * 1.15 = 115, depois piso 0.5 -> 58
    expect(PENALTY_FLOOR).toBe(0.5);
    expect(result.reward.xp).toBe(58);
    expect(result.applied).toEqual(['class-mage', 'durability']);
  });

  it('respects gentleMode and penaltiesEnabled on Sanity clamping', () => {
    expect(clampSanity(undefined)).toBe(100);
    expect(clampSanity(150)).toBe(100);
    expect(clampSanity(-10)).toBe(0);

    expect(applySanityDelta(80, -15)).toBe(65);
    expect(applySanityDelta(80, -15, { gentleMode: true })).toBe(80);
    expect(applySanityDelta(80, -15, { penaltiesEnabled: false })).toBe(80);
    expect(applySanityDelta(80, 10, { gentleMode: true })).toBe(90);
  });

  it('EnergyReader falls back to 60 when absent and persists manual discrete readings', async () => {
    const initial = await h.energy.read(U);
    expect(initial.level).toBe(NEUTRAL_ENERGY_FALLBACK);
    expect(initial.fallback).toBe(true);

    await h.character.setManualEnergy(U, 85, NOW);
    const snap = await h.character.snapshot(U, { tzOffsetMinutes: 180 }, NOW);
    expect(snap.energy).toBe(85);
    expect(snap.sanity).toBe(100);
    // Energia e Mana são uma barra só (ADR-023)
    expect(snap.mana).toBe(snap.energy);
    expect((snap.class as { energyFallback: boolean }).energyFallback).toBe(false);
  });

  it('switches class at most once per local day and blocks switching during active combat', async () => {
    const s1 = await h.character.switchClass(U, 'mage', NOW);
    expect((s1.class as { id: string; canSwitchToday: boolean }).id).toBe('mage');
    expect((s1.class as { canSwitchToday: boolean }).canSwitchToday).toBe(false);

    await expect(h.character.switchClass(U, 'rogue', NOW)).rejects.toThrow(BadRequestException);

    // Próximo dia libera nova troca, a menos que esteja em combate ativo
    const tomorrow = new Date('2026-12-11T15:00:00.000Z');
    await h.ledger.setExtra(U, { combatActive: true });
    await expect(h.character.switchClass(U, 'rogue', tomorrow)).rejects.toThrow(ConflictException);

    await h.ledger.setExtra(U, { combatActive: false });
    const s2 = await h.character.switchClass(U, 'guardian', tomorrow);
    expect((s2.class as { id: string }).id).toBe('guardian');
  });
});
