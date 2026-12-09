import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetDurabilityState, useDurability, type DurabilityState } from '~/composables/useDurability';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const sampleState: DurabilityState = {
  enabled: true,
  value: 35,
  pillars: {
    sleep: { value: 30, calibrating: false, daysWithData: 3 },
    food: { value: 40, calibrating: false, daysWithData: 3 },
    order: { value: 35, calibrating: false, daysWithData: 3 },
  },
  damaged: true,
  bypassToday: false,
  sleepAnsweredToday: false,
  debt: {
    weakestPillars: ['sleep', 'order'],
    suggestions: [{ taskId: null, pillar: 'sleep', title: 'Deitar 30 min mais cedo' }],
  },
  noDataDays: null,
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetCharacterState();
  resetDurabilityState();
  http.get.mockReset();
  http.post.mockReset();
});

describe('useDurability', () => {
  it('reuses durability from character snapshot before explicit fetch', () => {
    useCharacter().snapshot.value = { status: 'active', durability: sampleState } as any;
    const { state } = useDurability();
    expect(state.value?.value).toBe(35);
    expect(state.value?.damaged).toBe(true);
  });

  it('fetches durability state from /durability/:userId', async () => {
    http.get.mockResolvedValue(sampleState);
    const { state, fetchDurability } = useDurability();
    await fetchDurability('u1');
    expect(http.get).toHaveBeenCalledWith('/durability/u1');
    expect(state.value).toEqual(sampleState);
  });

  it('records sleep and food signals and updates state', async () => {
    const updated = { ...sampleState, sleepAnsweredToday: true, value: 55, damaged: false };
    http.post.mockResolvedValue(updated);
    const { state, recordSleep, recordFood } = useDurability();

    await recordSleep('good', 'u1');
    expect(http.post).toHaveBeenCalledWith('/durability/u1/signals', {
      pillar: 'sleep',
      answer: 'good',
    });
    expect(state.value?.sleepAnsweredToday).toBe(true);

    await recordFood('ate', 'u1');
    expect(http.post).toHaveBeenCalledWith('/durability/u1/signals', {
      pillar: 'food',
      answer: 'ate',
    });
  });

  it('requests daily bypass via POST /durability/:userId/bypass', async () => {
    http.post.mockResolvedValue({ ...sampleState, bypassToday: true });
    const { state, bypass } = useDurability();
    await bypass('u1');
    expect(http.post).toHaveBeenCalledWith('/durability/u1/bypass', {});
    expect(state.value?.bypassToday).toBe(true);
  });
});
