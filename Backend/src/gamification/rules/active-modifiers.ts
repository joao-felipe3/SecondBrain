// Monta a lista de modificadores ativos a partir das configurações. É o único lugar que decide "quais regras extras
// valem agora"; a Fase 10 troca esta lista pela da classe do personagem.
import type { RewardModifier } from './reward-modifiers';
import { deepFocusModifier, isActiveTier, variableRewardModifier } from './bonus-rules.util';
import { criticalSanityModifier, restedXpModifier } from './day-energy.util';
import { VITAL_THRESHOLDS } from './vitals-view.util';
import { earlyExitActive, earlyExitModifier, type ContractExit } from './contract-rules.util';
import { SMALL_WINS_TUNING } from './consistency-rules.util';
import { DURABILITY_TUNING, durabilityPenaltyModifier } from './durability-rules.util';
import { resolveCharacterClass, type CharacterClass, type CharacterClassId } from './character-classes';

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
  restedXpEnabled?: boolean;
  vitalInteractionsEnabled?: boolean;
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
  /** Última saída antecipada de um contrato de foco. */
  contractExit?: ContractExit | null;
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
  /** Habilidades utilitárias desbloqueadas na Skill Tree (Fase 10, Fatia 5). */
  unlockedSkillIds?: string[];
  /** Streak atual em dias (para habilidades de consistência). */
  currentStreakDays?: number;
  /** O sono do dia foi "bem"? (Fase 14: descansado rende mais XP) */
  sleptWell?: boolean;
  /** Sanidade atual (0 a 100). */
  sanity?: number;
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
  if (state.sleptWell && settings.restedXpEnabled !== false) list.push(restedXpModifier);
  const cls =
    state.characterClass && typeof state.characterClass === 'object'
      ? state.characterClass
      : resolveCharacterClass(state.characterClass);
  list.push(...cls.rewardModifiers());
  const skills = new Set(state.unlockedSkillIds ?? []);
  if (skills.has('focus_deep_mastery')) {
    list.push({
      id: 'skill-focus-deep-mastery',
      applies: (ctx) =>
        (ctx.source === 'focus-session' &&
          ctx.facts?.kind === 'maker' &&
          ctx.facts?.completed === true) ||
        (ctx.source === 'task-completed' &&
          ctx.facts?.taskKind !== 'upkeep' &&
          (Number(ctx.facts?.difficulty ?? 0) >= 3 || Number(ctx.facts?.pomodorosPlanned ?? 0) >= 3)),
      apply: (reward) => ({
        ...reward,
        xp: Math.round(reward.xp * 1.1),
        explanation: [...reward.explanation, 'Skill Maestria Profunda: +10% XP'],
      }),
    });
  }
  if (skills.has('exec_anchor_extend')) {
    list.push({
      id: 'skill-exec-anchor-extend',
      applies: (ctx) => ctx.source === 'task-completed' && ctx.facts?.anchorCombo === true,
      apply: (reward) => ({
        ...reward,
        xp: Math.round(reward.xp * 1.1),
        explanation: [...reward.explanation, 'Skill Eco da Âncora: +10% XP'],
      }),
    });
  }
  if (skills.has('cons_steady_aura') && (state.currentStreakDays ?? 0) >= 7) {
    list.push({
      id: 'skill-cons-steady-aura',
      applies: (ctx) => ctx.source === 'task-completed',
      apply: (reward) => ({
        ...reward,
        xp: Math.round(reward.xp * 1.1),
        explanation: [...reward.explanation, 'Skill Aura Inabalável: +10% XP'],
      }),
    });
  }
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
  if (
    typeof state.sanity === 'number' &&
    state.sanity < VITAL_THRESHOLDS.sanity.critical &&
    settings.vitalInteractionsEnabled !== false &&
    settings.penaltiesEnabled !== false &&
    !settings.gentleMode
  ) {
    list.push(criticalSanityModifier);
  }
  if (
    earlyExitActive(state.contractExit, state.now ?? new Date()) &&
    settings.penaltiesEnabled !== false &&
    !settings.gentleMode
  ) {
    list.push(earlyExitModifier);
  }
  if (settings.gentleMode) list.push(gentleModifier);
  return list;
}
