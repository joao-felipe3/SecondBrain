// Monta a lista de modificadores ativos a partir das configurações. É o único lugar que decide "quais regras extras
// valem agora"; a Fase 10 troca esta lista pela da classe do personagem.
import type { RewardModifier } from './reward-modifiers';

/** As configurações que os modificadores consultam. */
export interface ModifierSettings {
  gentleMode?: boolean;
  penaltiesEnabled?: boolean;
  variableRewardsTier?: string;
}

/** A lista vazia por enquanto; cada onda acrescenta os seus. */
export function activeModifiers(settings: ModifierSettings | null | undefined): RewardModifier[] {
  const list: RewardModifier[] = [];
  if (!settings) return list;
  return list;
}
