// Monta a lista de modificadores ativos a partir das configurações. É o único lugar que decide "quais regras extras
// valem agora"; a Fase 10 troca esta lista pela da classe do personagem.
import type { RewardModifier } from './reward-modifiers';
import { deepFocusModifier, isActiveTier, variableRewardModifier } from './bonus-rules.util';
import { SMALL_WINS_TUNING } from './consistency-rules.util';
import { DURABILITY_TUNING, durabilityPenaltyModifier } from './durability-rules.util';
import {
  resolveCharacterClass,
  type CharacterClass,
  type CharacterClassId,
} from './character-classes';

/** As configurações que os modificadores consultam. */
export interface ModifierSettings {
  gentleMode?: boolean;
  penaltiesEnabled?: boolean;
  variableRewardsTier?: string;
  /** Bônus do foco profundo em % (0 desliga). */
  deepFocusBonus?: number;
  durabilityEnabled?: boolean;
  deepMissionMinDifficulty?: number;
  deepMissionMinPomodoros?: number;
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

/** Combo X2 (Fase 9): tarefa concluída até 30 min depois da âncora presa a ela rende XP e moedas em dobro (o butim não). */
export const ANCHOR_COMBO_FACTOR = 2;
export const anchorComboModifier: RewardModifier = {
  id: 'anchor-combo',
  applies: (ctx) => ctx.source === 'task-completed' && ctx.facts?.anchorCombo === true,
  apply: (reward) => ({
    ...reward,
    xp: Math.round(reward.xp * ANCHOR_COMBO_FACTOR),
    coins: Math.round(reward.coins * ANCHOR_COMBO_FACTOR),
    explanation: [...reward.explanation, 'Combo X2: tarefa feita logo depois da âncora'],
  }),
};

/** Estado do personagem que liga modificadores com janela de tempo. */
export interface ModifierState {
  /** Fim do modo vitórias pequenas (ISO), se ligado. */
  smallWinsUntil?: string | null;
  /** Agora, para comparar a janela. */
  now?: Date;
  /** Durabilidade atual (0 a 100), quando habilitada. */
  durability?: number | null;
  /** Dia local (AAAA-MM-DD) em que a penalidade de Durabilidade foi dispensada. */
  durabilityBypassDay?: string | null;
  /** Dia local atual (AAAA-MM-DD), para checar o bypass. */
  today?: string;
  /** Classe metodológica ativa do personagem (Fase 10, Fatia 1). */
  characterClass?: CharacterClassId | CharacterClass | null;
}

/** Modo vitórias pequenas (item 20): tarefas fáceis (dificuldade até 2) rendem em dobro enquanto ele dura. */
export const smallWinsModifier: RewardModifier = {
  id: 'small-wins',
  applies: (ctx) => ctx.source === 'task-completed' && Number(ctx.facts?.difficulty ?? 0) <= 2,
  apply: (reward) => ({
    ...reward,
    xp: Math.round(reward.xp * SMALL_WINS_TUNING.easyTaskFactor),
    coins: Math.round(reward.coins * SMALL_WINS_TUNING.easyTaskFactor),
    explanation: [...reward.explanation, 'Vitórias pequenas: reforço em dobro'],
  }),
};

/** O modo vitórias pequenas está valendo agora? */
export function smallWinsActive(state: ModifierState = {}): boolean {
  if (!state.smallWinsUntil) return false;
  const until = new Date(state.smallWinsUntil).getTime();
  return Number.isFinite(until) && until > (state.now ?? new Date()).getTime();
}

/** Os modificadores que valem com estas configurações, na ordem em que são aplicados. */
export function activeModifiers(
  settings: ModifierSettings | null | undefined,
  state: ModifierState = {},
): RewardModifier[] {
  const list: RewardModifier[] = [];
  if (!settings) return list;
  if (smallWinsActive(state)) list.push(smallWinsModifier);
  // ordem: primeiro o mérito (foco profundo), depois a sorte (sobre o valor já merecido), por último o Gentil
  const deep = Number(settings.deepFocusBonus ?? 50);
  if (deep > 0) list.push(deepFocusModifier(deep));
  // o Combo vem do mérito de ter feito a rotina; vale antes da sorte e do corte da Durabilidade (que entra na Fatia 4)
  list.push(anchorComboModifier);
  const cls =
    state.characterClass && typeof state.characterClass === 'object'
      ? state.characterClass
      : resolveCharacterClass(state.characterClass);
  list.push(...cls.rewardModifiers());
  if (isActiveTier(settings.variableRewardsTier)) {
    list.push(variableRewardModifier(settings.variableRewardsTier));
  }
  const durabilityBypassed =
    Boolean(state.durabilityBypassDay) &&
    Boolean(state.today) &&
    state.durabilityBypassDay === state.today;
  if (
    settings.durabilityEnabled === true &&
    typeof state.durability === 'number' &&
    state.durability < DURABILITY_TUNING.damagedBelow &&
    !durabilityBypassed
  ) {
    list.push(
      durabilityPenaltyModifier({
        deepMissionMinDifficulty: settings.deepMissionMinDifficulty,
        deepMissionMinPomodoros: settings.deepMissionMinPomodoros,
      }),
    );
  }
  if (settings.gentleMode) list.push(gentleModifier);
  return list;
}
