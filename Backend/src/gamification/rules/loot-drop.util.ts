// Butim da missão: ao concluir uma tarefa difícil, de marco ou de prevenção de risco, o jogo entrega um prêmio. Tudo determinístico: o sorteio
// usa a chave do lançamento como semente (como o bônus surpresa), então o `rebuild` e o reprocessamento dão o mesmo
// prêmio. Os números ficam em `LOOT_TUNING`; o front espelha a tabela de raridade mínima em `lootDrops.ts`.
import { seededUnit } from './bonus-rules.util';

export const LOOT_RARITIES = ['comum', 'incomum', 'raro', 'epico', 'lendario'] as const;
export type LootRarity = (typeof LOOT_RARITIES)[number];
/** Moedas não entram: elas compram as recompensas da Taverna e vêm só do trabalho (até 23/12/2026 também caíam). */
export type LootKind = 'item' | 'xp';

export const LOOT_TUNING = {
  /** Dificuldade a partir da qual a conclusão rende butim (ou qualquer tarefa de marco). */
  minDifficulty: 3,
  /** Peso de cada raridade no sorteio (entre as permitidas). */
  weights: { comum: 55, incomum: 28, raro: 12, epico: 4, lendario: 1 } as Record<LootRarity, number>,
  /** Chance de o prêmio ser um item (se ainda houver item livre), por raridade. */
  itemChance: { comum: 0, incomum: 0.25, raro: 0.5, epico: 0.75, lendario: 1 } as Record<
    LootRarity,
    number
  >,
  /** XP do prêmio, por raridade. */
  xp: { comum: 10, incomum: 20, raro: 40, epico: 80, lendario: 160 } as Record<LootRarity, number>,
} as const;

/** Itens do herói que podem cair (ids do manifesto da arte), com a raridade de cada um. */
export const DROPPABLE_ITEMS: ReadonlyArray<{ id: string; rarity: LootRarity }> = [
  { id: 'manto-azul', rarity: 'comum' },
  { id: 'espada-curta', rarity: 'incomum' },
  { id: 'gato-preto', rarity: 'raro' },
];

export interface LootDropInput {
  /** a chave de idempotência do lançamento da tarefa */
  seed: string;
  difficulty: number | null | undefined;
  milestone: boolean;
  /** itens que o jogador já tem (não caem de novo) */
  ownedItemIds: readonly string[];
}

export interface LootDrop {
  rarity: LootRarity;
  kind: LootKind;
  itemId?: string;
  xp?: number;
}

/**
 * A conclusão desta tarefa rende butim? Difícil (3+), de um marco do projeto ou ação de mitigação de um risco.
 * Hoje nenhuma tela liga uma tarefa a um marco, e os textos do app não prometem esse prêmio. Antes de criar essa ligação,
 * rever a raridade mínima: até uma tarefa trivial de marco renderia 80 XP.
 */
export function deservesLootDrop(difficulty: unknown, milestone: boolean, prevention = false): boolean {
  return Number(difficulty ?? 0) >= LOOT_TUNING.minDifficulty || milestone || prevention;
}

/** Raridade mínima garantida: dificuldade 3 = incomum, 4 = raro, 5 ou marco = épico. */
export function minRarityFor(difficulty: number | null | undefined, milestone: boolean): LootRarity {
  const d = Number(difficulty ?? 0);
  if (milestone || d >= 5) return 'epico';
  if (d >= 4) return 'raro';
  return 'incomum';
}

/** Sorteia o butim da tarefa. */
export function rollDrop(input: LootDropInput): LootDrop {
  const min = LOOT_RARITIES.indexOf(minRarityFor(input.difficulty, input.milestone));
  const allowed = LOOT_RARITIES.slice(min);
  const total = allowed.reduce((sum, r) => sum + LOOT_TUNING.weights[r], 0);
  let pick = seededUnit(`${input.seed}:loot:rarity`) * total;
  let rarity = allowed[allowed.length - 1];
  for (const r of allowed) {
    pick -= LOOT_TUNING.weights[r];
    if (pick < 0) {
      rarity = r;
      break;
    }
  }

  const free = DROPPABLE_ITEMS.filter((item) => !input.ownedItemIds.includes(item.id));
  if (free.length && seededUnit(`${input.seed}:loot:kind`) < LOOT_TUNING.itemChance[rarity]) {
    // prefere o item mais raro que não passa da raridade sorteada; sem nenhum assim, qualquer item livre
    const rank = LOOT_RARITIES.indexOf(rarity);
    const fitting = free.filter((item) => LOOT_RARITIES.indexOf(item.rarity) <= rank);
    const pool = fitting.length ? fitting : free;
    const item = pool[Math.floor(seededUnit(`${input.seed}:loot:item`) * pool.length)];
    return { rarity, kind: 'item', itemId: item.id };
  }

  // sem item desta vez, ou todos já são da pessoa: XP
  return { rarity, kind: 'xp', xp: LOOT_TUNING.xp[rarity] };
}
