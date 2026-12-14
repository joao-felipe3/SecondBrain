import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import HeroClassSelector from '~/features/hero/components/HeroClassSelector.vue';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { CHARACTER_CLASS_CATALOG } from '~/composables/utils/character';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const baseSnapshot = {
  schemaVersion: 1,
  rulesVersion: 1,
  userId: 'u1',
  status: 'active' as const,
  level: 2,
  xp: 120,
  xpIntoLevel: 20,
  xpForNextLevel: 255,
  xpToNext: 235,
  coins: 30,
  hp: 100,
  maxHp: 100,
  mood: null,
  streak: null,
  achievements: [],
  modifiers: [],
  energy: 60,
  mana: 80,
  sanity: 100,
  class: { ...CHARACTER_CLASS_CATALOG[0]!, canSwitchToday: true },
  buffs: [],
  updatedAt: null,
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  http.post.mockReset();
});

describe('HeroClassSelector & character class API (Fase 10, Fatia 1)', () => {
  it('renders sanity, energy, and the 4 methodological classes', () => {
    useCharacter().snapshot.value = { ...baseSnapshot };
    const w = mount(HeroClassSelector);
    expect(w.text()).toContain('Sanidade 100/100');
    expect(w.text()).toContain('Energia 60/100');
    expect(w.findAll('.class-grid button').map((b) => b.text())).toEqual([
      'Aventureiro',
      'Mago',
      'Ladino',
      'Guardião',
    ]);
  });

  it('calls POST /character/:userId/class and disables switching when canSwitchToday is false', async () => {
    useCharacter().snapshot.value = { ...baseSnapshot };
    http.post.mockResolvedValue({
      ...baseSnapshot,
      class: { ...CHARACTER_CLASS_CATALOG[1]!, canSwitchToday: false },
    });

    const w = mount(HeroClassSelector);
    await w.findAll('.class-grid button')[1]!.trigger('click');
    await flushPromises();

    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/class$/), { classId: 'mage' });
    expect(w.text()).toContain('Classe: Mago');
    expect(w.text()).toContain('Troca de classe disponível 1× por dia');
    const rogueBtn = w.findAll('.class-grid button')[2]!;
    expect(rogueBtn.attributes('disabled')).toBeDefined();
  });

  it('sends discrete manual energy via setManualEnergy', async () => {
    http.post.mockResolvedValue({ ...baseSnapshot, energy: 75 });
    const ok = await useCharacter().setManualEnergy(75, 'u1');
    expect(ok).toBe(true);
    expect(http.post).toHaveBeenCalledWith('/character/u1/energy', { level: 75 });
  });
});
