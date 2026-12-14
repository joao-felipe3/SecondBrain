import type { QuestKind, Random } from '../adventure.types';

/** Ervas de um foco concluído: coleta rende 2 ou 3; caça, 0 ou 1. */
export function herbsForFocus(quest: QuestKind, random: Random): number {
  const base = quest === 'gather' ? 2 : 0;
  return base + (random() < 0.5 ? 0 : 1);
}
