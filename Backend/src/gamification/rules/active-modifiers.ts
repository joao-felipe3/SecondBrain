// Monta a lista de modificadores ativos a partir das configurações. É o único lugar que decide "quais regras extras
// valem agora"; a Fase 10 troca esta lista pela da classe do personagem.
import type { RewardModifier } from './reward-modifiers';

/** As configurações que os modificadores consultam. */
export interface ModifierSettings {
  gentleMode?: boolean;
  penaltiesEnabled?: boolean;
  variableRewardsTier?: string;
}

/** Modo Gentil (item 5): nenhuma perda de HP; os ganhos continuam. O histórico mostra que a perda foi perdoada. */
export const gentleModifier: RewardModifier = {
  id: 'gentle',
  applies: () => true,
  apply: (reward) =>
    reward.hp < 0
      ? { ...reward, hp: 0, explanation: [...reward.explanation, 'Modo Gentil: sem perda de vida'] }
      : reward,
};

/** Os modificadores que valem com estas configurações, na ordem em que são aplicados. */
export function activeModifiers(settings: ModifierSettings | null | undefined): RewardModifier[] {
  const list: RewardModifier[] = [];
  if (!settings) return list;
  if (settings.gentleMode) list.push(gentleModifier);
  return list;
}
