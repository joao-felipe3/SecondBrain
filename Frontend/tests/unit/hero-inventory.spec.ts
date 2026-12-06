import { describe, expect, it } from 'vitest';
import {
  ITEM_META,
  inventoryEntries,
  metaOf,
  ownedCount,
  type InventoryContext,
} from '~/features/hero/composables/heroInventory';
import { HERO_ITEMS, HERO_SLOTS } from '~/features/hero/composables/useHeroAvatar';
import type { AchievementView } from '~/composables/utils/character';

const achievement = (
  id: string,
  current: number,
  target: number,
  extra: Partial<AchievementView> = {},
) =>
  ({
    id,
    name: id,
    description: `Condição de ${id}.`,
    unlocked: current >= target,
    at: null,
    current,
    target,
    ...extra,
  }) as AchievementView;

const ctx = (extra: Partial<InventoryContext> = {}): InventoryContext => ({
  level: 1,
  achievements: [
    achievement('first-task', 0, 1),
    achievement('hard-5', 2, 5),
    achievement('streak-7', 0, 7),
  ],
  equipped: {},
  ...extra,
});
const entry = (c: InventoryContext, id: string) => inventoryEntries(c).find((e) => e.item.id === id)!;

describe('inventário do herói', () => {
  it('todo item do manifesto está cadastrado e as conquistas citadas existem no servidor', () => {
    for (const item of HERO_ITEMS) expect(ITEM_META[item.id], item.id).toBeDefined();
    const ids = Object.values(ITEM_META).flatMap((m) =>
      m.unlock.kind === 'achievement' ? [m.unlock.id] : [],
    );
    expect(ids.sort()).toEqual(['first-task', 'hard-5', 'streak-7']);
  });

  it('personagem novo começa com tudo bloqueado e mostra a condição com o progresso', () => {
    const entries = inventoryEntries(ctx());
    expect(entries.every((e) => e.state === 'locked')).toBe(true);
    expect(ownedCount(entries)).toBe(0);
    const sword = entry(ctx(), 'espada-curta');
    expect(sword.requirement).toBe('Condição de hard-5.');
    expect(sword.progress).toEqual({ current: 2, target: 5 });
  });

  it('a conquista libera o item; equipado vira equipado e some a condição', () => {
    const unlocked = ctx({ achievements: [achievement('hard-5', 5, 5)] });
    expect(entry(unlocked, 'espada-curta')).toMatchObject({
      state: 'available',
      requirement: '',
      progress: null,
    });
    const worn = ctx({
      achievements: [achievement('hard-5', 5, 5)],
      equipped: { arma: 'espada-curta' },
    });
    expect(entry(worn, 'espada-curta').state).toBe('equipped');
  });

  it('quem já usa o item o mantém mesmo sem cumprir a regra, e ao desequipar ele volta a bloquear', () => {
    expect(entry(ctx({ equipped: { capa: 'manto-azul' } }), 'manto-azul').state).toBe('equipped');
    expect(entry(ctx({ equipped: {} }), 'manto-azul').state).toBe('locked');
  });

  it('sem resposta do servidor o item fica bloqueado, com o texto de reserva', () => {
    const e = entry(ctx({ achievements: undefined }), 'gato-preto');
    expect(e.state).toBe('locked');
    expect(e.requirement).toBe('Chegar a 7 dias seguidos de ação.');
    expect(e.progress).toBeNull();
  });

  it('item novo sem cadastro vale como comum e liberado', () => {
    expect(metaOf('capa-nova')).toMatchObject({ rarity: 'comum', unlock: { kind: 'always' } });
  });

  it('os itens saem na ordem dos espaços', () => {
    const slots = inventoryEntries(ctx()).map((e) => HERO_SLOTS.indexOf(e.item.slot));
    expect(slots).toEqual([...slots].sort((a, b) => a - b));
  });
});
