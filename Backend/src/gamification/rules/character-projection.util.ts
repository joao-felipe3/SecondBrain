// Projeção do personagem: dobra os lançamentos do razão, na ordem, num total. A mesma função serve à atualização
// incremental (um lançamento por vez) e ao rebuild (todos desde o zero), então os dois sempre dão o mesmo resultado.
import { REWARD_TUNING } from './reward-rules.util';

export interface LedgerDeltas {
  xp: number;
  coins: number;
  hp: number;
}

export interface CharacterTotals {
  xp: number;
  coins: number;
  hp: number;
  maxHp: number;
  /** Quantos lançamentos foram dobrados. */
  entries: number;
}

export const initialTotals = (maxHp: number = REWARD_TUNING.maxHp): CharacterTotals => ({
  xp: 0,
  coins: 0,
  hp: maxHp,
  maxHp,
  entries: 0,
});

const finite = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Aplica um lançamento. XP e moedas nunca ficam negativos (uma compra sem saldo é barrada antes); o HP fica entre 1 e o
 * máximo (o personagem nunca "morre").
 */
export function applyEntry(totals: CharacterTotals, deltas: Partial<LedgerDeltas>): CharacterTotals {
  return {
    xp: Math.max(0, totals.xp + finite(deltas.xp)),
    coins: Math.max(0, totals.coins + finite(deltas.coins)),
    hp: Math.min(totals.maxHp, Math.max(1, totals.hp + finite(deltas.hp))),
    maxHp: totals.maxHp,
    entries: totals.entries + 1,
  };
}

export function foldEntries(
  entries: ReadonlyArray<{ deltas?: Partial<LedgerDeltas> | null }>,
  maxHp: number = REWARD_TUNING.maxHp,
): CharacterTotals {
  return entries.reduce((acc, entry) => applyEntry(acc, entry.deltas ?? {}), initialTotals(maxHp));
}
