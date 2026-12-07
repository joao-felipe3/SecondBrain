// O butim da missão (o servidor sorteia; a regra e os números estão em `loot-drop.util.ts` do Backend). Aqui ficam
// só os rótulos e a raridade mínima garantida, para o cartão da tarefa dizer o que se espera ganhar.
import { LOOT_RARITIES, deservesLoot, type LootRarityKey } from '~/composables/useLoot';

/** Raridade mínima garantida: dificuldade 3 = incomum, 4 = raro, 5 ou marco = épico. Sem butim: `null`. */
export function minLootRarity(task: Record<string, unknown> | null | undefined): LootRarityKey | null {
  if (!deservesLoot(task) && task?.prevention !== true) return null;
  const difficulty = Number(task?.difficult ?? 0);
  if (Boolean(task?.milestoneId) || difficulty >= 5) return 'epico';
  if (difficulty >= 4) return 'raro';
  return 'incomum';
}

export const lootRarityLabel = (key: LootRarityKey): string =>
  LOOT_RARITIES.find((r) => r.key === key)?.label ?? key;
