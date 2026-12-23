import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { LOOT_REFRESH_DELAYS_MS, offerLootFor, resetLootState, useLoot } from '~/composables/useLoot';
import { resetCharacterState, useCharacter } from '~/composables/useCharacter';
import { resetSettingsState, useSettings } from '~/composables/useSettings';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
import {
  LOOT_SEEN_KEY,
  dismissDrop,
  resetLootDrops,
  syncLootDrops,
} from '~/features/loot/composables/useLootDrops';
import { useLootDrops } from '~/features/loot/composables/useLootDrops';
import { minLootRarity } from '~/features/loot/composables/lootDrops';
import { inventoryEntries } from '~/features/hero/composables/heroInventory';
import type { LootDropView } from '~/composables/utils/character';

const drop = (id: string): LootDropView => ({
  id,
  rarity: 'raro',
  kind: 'coins',
  itemId: null,
  coins: 60,
  xp: 0,
  taskName: id,
  at: null,
});

beforeEach(() => {
  window.localStorage.clear();
  resetLootDrops();
});

describe('syncLootDrops', () => {
  it('na primeira leitura do navegador, o que já existe conta como visto', () => {
    syncLootDrops([drop('a'), drop('b')]);
    expect(useLootDrops().pendingDrop.value).toBeNull();
    expect(JSON.parse(window.localStorage.getItem(LOOT_SEEN_KEY)!)).toEqual(['a', 'b']);
  });

  it('um butim novo abre; ao fechar, não reabre; vários vêm um de cada vez, do mais antigo', () => {
    syncLootDrops([drop('a')]);
    syncLootDrops([drop('c'), drop('b'), drop('a')]);
    const { pendingDrop } = useLootDrops();
    expect(pendingDrop.value?.id).toBe('b');
    syncLootDrops([drop('c'), drop('b'), drop('a')]);
    expect(pendingDrop.value?.id).toBe('b');
    dismissDrop();
    syncLootDrops([drop('c'), drop('b'), drop('a')]);
    expect(pendingDrop.value?.id).toBe('c');
    dismissDrop();
    syncLootDrops([drop('c'), drop('b'), drop('a')]);
    expect(pendingDrop.value).toBeNull();
  });

  it('lembra o que foi visto entre recarregamentos', () => {
    syncLootDrops([drop('a')]);
    syncLootDrops([drop('b'), drop('a')]);
    dismissDrop();
    resetLootDrops();
    syncLootDrops([drop('b'), drop('a')]);
    expect(useLootDrops().pendingDrop.value).toBeNull();
  });
});

describe('minLootRarity', () => {
  it('garante a raridade pela dificuldade; fácil não rende butim', () => {
    expect(minLootRarity({ difficult: 2 })).toBeNull();
    expect(minLootRarity({ difficult: 3 })).toBe('incomum');
    expect(minLootRarity({ difficult: 4 })).toBe('raro');
    expect(minLootRarity({ difficult: 5 })).toBe('epico');
    expect(minLootRarity({ difficult: 1, milestoneId: 'm' })).toBe('epico');
    expect(minLootRarity({ difficult: 1, prevention: true })).toBe('incomum');
  });
});

describe('inventário: item que caiu como butim', () => {
  it('libera o item sem cumprir a conquista', () => {
    const find = (lootItems?: string[]) =>
      inventoryEntries({ level: 1, achievements: [], equipped: {}, lootItems }).find(
        (e) => e.item.id === 'gato-preto',
      )!;
    expect(find().state).toBe('locked');
    expect(find(['gato-preto']).state).toBe('available');
  });
});

describe('offerLootFor: espera o butim chegar do servidor', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    resetCharacterState();
    http.get.mockReset().mockResolvedValue({ status: 'active', level: 1, xp: 0 });
  });
  afterEach(() => vi.useRealTimers());

  it('olha o personagem de novo algumas vezes depois de concluir uma missão difícil', async () => {
    useCharacter().snapshot.value = { status: 'active', level: 1, xp: 0 } as any;
    offerLootFor({ _id: 't', name: 'Difícil', difficult: 4 });
    expect(http.get).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(Math.max(...LOOT_REFRESH_DELAYS_MS) + 10);
    expect(http.get).toHaveBeenCalledTimes(LOOT_REFRESH_DELAYS_MS.length);
  });

  it('ação de prevenção espera o butim, sem pedir para guardar um modelo', async () => {
    resetLootState();
    useCharacter().snapshot.value = { status: 'active', level: 1, xp: 0 } as any;
    offerLootFor({ _id: 't', name: 'Mitigar', difficult: 1, prevention: true });
    expect(useLoot().offer.value).toBeNull();
    await vi.advanceTimersByTimeAsync(Math.max(...LOOT_REFRESH_DELAYS_MS) + 10);
    expect(http.get).toHaveBeenCalledTimes(LOOT_REFRESH_DELAYS_MS.length);
  });

  it('com o butim desligado, não espera prêmio nem oferece modelo', async () => {
    resetLootState();
    useSettings().settings.value = { lootDropsEnabled: false } as any;
    useCharacter().snapshot.value = { status: 'active', level: 1, xp: 0 } as any;
    offerLootFor({ _id: 't', name: 'Difícil', difficult: 5 });
    expect(useLoot().offer.value).toBeNull();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(http.get).not.toHaveBeenCalled();
    resetSettingsState();
  });

  it('tarefa fácil não pede nada', async () => {
    useCharacter().snapshot.value = { status: 'active', level: 1, xp: 0 } as any;
    offerLootFor({ _id: 't', name: 'Fácil', difficult: 1 });
    await vi.advanceTimersByTimeAsync(10_000);
    expect(http.get).not.toHaveBeenCalled();
  });
});
