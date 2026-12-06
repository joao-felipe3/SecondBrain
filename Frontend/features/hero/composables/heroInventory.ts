// Inventário do herói: o que cada item do manifesto da arte (`hero-avatar.json`) quer dizer no jogo.
// O manifesto é gerado (`scripts/hero-avatar/build.py`) e só conhece arte: id, nome, espaço, imagem. Aqui ficam a
// raridade, a história e a regra de desbloqueio. Item novo no manifesto sem cadastro aqui nunca fica escondido:
// vale como comum e liberado.
import type { AchievementView } from '~/composables/utils/character';
import {
  HERO_ITEMS,
  HERO_SLOTS,
  type HeroEquipped,
  type HeroItem,
  type HeroSlot,
} from '~/features/hero/composables/useHeroAvatar';

export type Rarity = 'comum' | 'incomum' | 'raro';

/** Como o item é conquistado: sempre liberado, nível mínimo ou uma conquista do jogo (`ACHIEVEMENTS` do Backend). */
export type UnlockRule =
  | { kind: 'always' }
  | { kind: 'level'; level: number }
  | { kind: 'achievement'; id: string; fallback: string };

export interface ItemMeta {
  rarity: Rarity;
  /** uma linha de história */
  lore: string;
  unlock: UnlockRule;
}

export const RARITY_LABEL: Record<Rarity, string> = {
  comum: 'Comum',
  incomum: 'Incomum',
  raro: 'Raro',
};

export const SLOT_LABEL: Record<HeroSlot, string> = { capa: 'Capa', familiar: 'Familiar', arma: 'Arma' };

const DEFAULT_META: ItemMeta = { rarity: 'comum', lore: '', unlock: { kind: 'always' } };

/** O cadastro de jogo dos itens, pelo id do manifesto. */
export const ITEM_META: Record<string, ItemMeta> = {
  'manto-azul': {
    rarity: 'comum',
    lore: 'O manto azul de quem já assinou o primeiro contrato da guilda.',
    unlock: { kind: 'achievement', id: 'first-task', fallback: 'Concluir a primeira tarefa.' },
  },
  'espada-curta': {
    rarity: 'incomum',
    lore: 'Lâmina curta e leal, forjada para quem já enfrentou tarefas difíceis.',
    unlock: { kind: 'achievement', id: 'hard-5', fallback: 'Concluir 5 tarefas difíceis.' },
  },
  'gato-preto': {
    rarity: 'raro',
    lore: 'Um gato que só adota quem aparece todos os dias.',
    unlock: { kind: 'achievement', id: 'streak-7', fallback: 'Chegar a 7 dias seguidos de ação.' },
  },
};

export const metaOf = (itemId: string): ItemMeta => ITEM_META[itemId] ?? DEFAULT_META;

export type InventoryState = 'equipped' | 'available' | 'locked';

export interface InventoryEntry {
  item: HeroItem;
  meta: ItemMeta;
  state: InventoryState;
  /** a condição, quando ainda falta cumprir ("Concluir 5 tarefas difíceis."); vazio se já está liberado */
  requirement: string;
  /** progresso da conquista (2 de 5), quando o servidor informou */
  progress: { current: number; target: number } | null;
}

export interface InventoryContext {
  level: number;
  /** itens que já caíram como butim de missão */
  lootItems?: string[];
  /** as conquistas do personagem; `undefined` enquanto o servidor não respondeu */
  achievements: AchievementView[] | undefined;
  equipped: HeroEquipped;
}

/** O item está liberado pela regra (sem contar o que já está equipado)? */
function checkUnlock(
  rule: UnlockRule,
  ctx: Pick<InventoryContext, 'level' | 'achievements'>,
): { unlocked: boolean; requirement: string; progress: InventoryEntry['progress'] } {
  if (rule.kind === 'always') return { unlocked: true, requirement: '', progress: null };
  if (rule.kind === 'level') {
    return {
      unlocked: ctx.level >= rule.level,
      requirement: `Chegar ao nível ${rule.level}.`,
      progress: { current: Math.min(ctx.level, rule.level), target: rule.level },
    };
  }
  const achievement = ctx.achievements?.find((a) => a.id === rule.id);
  return {
    unlocked: achievement?.unlocked === true,
    requirement: achievement?.description || rule.fallback,
    progress: achievement ? { current: achievement.current, target: achievement.target } : null,
  };
}

/**
 * Os itens do inventário na ordem dos espaços. Item equipado continua equipável mesmo que a regra não bata (quem já
 * usa o item não o perde); depois de desequipado, só volta se estiver liberado.
 */
export function inventoryEntries(ctx: InventoryContext): InventoryEntry[] {
  const entries = HERO_ITEMS.map((item): InventoryEntry => {
    const meta = metaOf(item.id);
    const checked = checkUnlock(meta.unlock, ctx);
    // o butim de missão também libera o item, sem cumprir a regra
    const dropped = ctx.lootItems?.includes(item.id) === true;
    const unlocked = checked.unlocked || dropped;
    const { requirement, progress } = checked;
    const equipped = ctx.equipped[item.slot] === item.id;
    const state: InventoryState = equipped ? 'equipped' : unlocked ? 'available' : 'locked';
    return {
      item,
      meta,
      state,
      requirement: unlocked ? '' : requirement,
      progress: unlocked ? null : progress,
    };
  });
  const order = (slot: HeroSlot) => HERO_SLOTS.indexOf(slot);
  return entries.sort((a, b) => order(a.item.slot) - order(b.item.slot));
}

/** Quantos itens o jogador já tem (liberados ou equipados). */
export const ownedCount = (entries: InventoryEntry[]) =>
  entries.filter((e) => e.state !== 'locked').length;
