// Monta a lista de modificadores ativos a partir das configurações. É o único lugar que decide "quais regras extras
// valem agora"; a Fase 10 troca esta lista pela da classe do personagem.
import type { RewardModifier } from './reward-modifiers';
import { deepFocusModifier, isActiveTier, variableRewardModifier } from './bonus-rules.util';

/** As configurações que os modificadores consultam. */
export interface ModifierSettings {
  gentleMode?: boolean;
  penaltiesEnabled?: boolean;
  variableRewardsTier?: string;
  /** Bônus do foco profundo em % (0 desliga). */
  deepFocusBonus?: number;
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
  // ordem: primeiro o mérito (foco profundo), depois a sorte (sobre o valor já merecido), por último o Gentil
  const deep = Number(settings.deepFocusBonus ?? 50);
  if (deep > 0) list.push(deepFocusModifier(deep));
  if (isActiveTier(settings.variableRewardsTier)) {
    list.push(variableRewardModifier(settings.variableRewardsTier));
  }
  if (settings.gentleMode) list.push(gentleModifier);
  return list;
}
