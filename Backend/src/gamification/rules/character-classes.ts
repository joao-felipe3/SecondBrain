// Estratégias de Classe Metodológica (Fase 10, Fatia 1 — itens 22 a 25, 39).
// O motor de combate e `activeModifiers` dependem apenas da interface `CharacterClass` (zero `if/else` espalhado).
import type { RewardModifier } from './reward-modifiers';

export const CHARACTER_CLASS_IDS = ['adventurer', 'mage', 'rogue', 'guardian'] as const;
export type CharacterClassId = (typeof CHARACTER_CLASS_IDS)[number];
export const DEFAULT_CHARACTER_CLASS: CharacterClassId = 'adventurer';

export interface CharacterClass {
  readonly id: CharacterClassId;
  readonly name: string;
  readonly title: string;
  readonly description: string;
  /** Minutos de foco contínuo até entrar em FLOW_STATE (padrão 16). */
  readonly flowThresholdMinutes: number;
  /** Multiplicador de DPS durante CHARGING. */
  readonly chargingDpsMultiplier: number;
  /** Multiplicador de DPS durante FLOW_STATE. */
  readonly flowDpsMultiplier: number;
  /** Dano base de Sanidade ao sofrer uma interrupção. */
  readonly interruptionSanityDrain: number;
  /** Fração de resistência ao REGEN do Boss (0 a 1). */
  readonly regenResistance: number;
  /** Janela em minutos do Combo X2 após tocar uma âncora. */
  readonly anchorComboWindowMinutes: number;
  /** Modificadores de recompensa plugáveis no pipeline do razão. */
  rewardModifiers(): RewardModifier[];
}

const adventurerModifier: RewardModifier = {
  id: 'class-adventurer',
  applies: (ctx) => ctx.source === 'task-completed' && ctx.facts?.taskKind !== 'upkeep',
  apply: (reward) => ({
    ...reward,
    xp: Math.round(reward.xp * 1.05),
    explanation: [...reward.explanation, 'Aventureiro (Versátil): +5% XP'],
  }),
};

export const ADVENTURER_CLASS: CharacterClass = {
  id: 'adventurer',
  name: 'Aventureiro',
  title: 'Versátil da Guilda',
  description:
    'Equilíbrio entre foco, agilidade e consistência, sem penalidades extras, com +5% de XP em toda tarefa que não seja de manutenção.',
  flowThresholdMinutes: 16,
  chargingDpsMultiplier: 1,
  flowDpsMultiplier: 1,
  interruptionSanityDrain: 5,
  regenResistance: 0,
  anchorComboWindowMinutes: 30,
  rewardModifiers: () => [adventurerModifier],
};

const mageModifier: RewardModifier = {
  id: 'class-mage',
  applies: (ctx) =>
    (ctx.source === 'task-completed' &&
      ctx.facts?.taskKind !== 'upkeep' &&
      (Number(ctx.facts?.difficulty ?? 0) >= 3 || Number(ctx.facts?.pomodorosPlanned ?? 0) >= 3)) ||
    (ctx.source === 'focus-session' && ctx.facts?.kind === 'maker' && ctx.facts?.completed === true),
  apply: (reward) => ({
    ...reward,
    xp: Math.round(reward.xp * 1.15),
    explanation: [...reward.explanation, 'Mago (Deep Work): +15% XP'],
  }),
};

export const MAGE_CLASS: CharacterClass = {
  id: 'mage',
  name: 'Mago',
  title: 'Arcanista do Deep Work',
  description:
    'Entra em Flow mais cedo (12 min), causa +25% de DPS em Flow e ganha +15% de XP em Quests profundas e Blocos Maker, mas aquece mais devagar e perde mais Sanidade ao ser interrompido.',
  flowThresholdMinutes: 12,
  chargingDpsMultiplier: 0.9,
  flowDpsMultiplier: 1.25,
  interruptionSanityDrain: 8,
  regenResistance: 0,
  anchorComboWindowMinutes: 30,
  rewardModifiers: () => [mageModifier],
};

const rogueModifier: RewardModifier = {
  id: 'class-rogue',
  applies: (ctx) =>
    (ctx.source === 'focus-session' && ctx.facts?.kind === 'sprint') ||
    (ctx.source === 'task-completed' && ctx.facts?.anchorCombo === true),
  apply: (reward) => ({
    ...reward,
    xp: Math.round(reward.xp * 1.15),
    coins: Math.round(reward.coins * 1.15),
    explanation: [...reward.explanation, 'Ladino (Agilidade & Âncoras): +15% XP e moedas'],
  }),
};

export const ROGUE_CLASS: CharacterClass = {
  id: 'rogue',
  name: 'Ladino',
  title: 'Batedor das Âncoras',
  description:
    'Causa +25% de DPS no aquecimento (Charging), estende a janela do Combo de Âncora para 45 min e ganha +15% de XP e moedas em sprints e no Combo de Âncora.',
  flowThresholdMinutes: 16,
  chargingDpsMultiplier: 1.25,
  flowDpsMultiplier: 1,
  interruptionSanityDrain: 5,
  regenResistance: 0,
  anchorComboWindowMinutes: 45,
  rewardModifiers: () => [rogueModifier],
};

const guardianModifier: RewardModifier = {
  id: 'class-guardian',
  applies: (ctx) =>
    ctx.source === 'task-completed' &&
    ctx.facts?.taskKind !== 'upkeep' &&
    (ctx.facts?.prevention === true || Number(ctx.facts?.durability ?? 0) >= 70),
  apply: (reward) => ({
    ...reward,
    xp: Math.round(reward.xp * 1.15),
    explanation: [...reward.explanation, 'Guardião (Rotina & Prevenção): +15% XP'],
  }),
};

export const GUARDIAN_CLASS: CharacterClass = {
  id: 'guardian',
  name: 'Guardião',
  title: 'Sentinela da Base',
  description:
    'Reduz em 30% o REGEN dos Bosses, sofre pouca perda de Sanidade (2) e ganha +15% XP com base firme ou prevenção.',
  flowThresholdMinutes: 16,
  chargingDpsMultiplier: 1,
  flowDpsMultiplier: 1,
  interruptionSanityDrain: 2,
  regenResistance: 0.3,
  anchorComboWindowMinutes: 30,
  rewardModifiers: () => [guardianModifier],
};

const CLASS_REGISTRY: Record<CharacterClassId, CharacterClass> = {
  adventurer: ADVENTURER_CLASS,
  mage: MAGE_CLASS,
  rogue: ROGUE_CLASS,
  guardian: GUARDIAN_CLASS,
};

export function isCharacterClassId(value: unknown): value is CharacterClassId {
  return typeof value === 'string' && value in CLASS_REGISTRY;
}

export function resolveCharacterClass(id: unknown): CharacterClass {
  return isCharacterClassId(id) ? CLASS_REGISTRY[id] : ADVENTURER_CLASS;
}

export function listCharacterClasses(): Array<Omit<CharacterClass, 'rewardModifiers'>> {
  return CHARACTER_CLASS_IDS.map((id) => {
    const meta: Partial<CharacterClass> = { ...CLASS_REGISTRY[id] };
    delete meta.rewardModifiers;
    return meta as Omit<CharacterClass, 'rewardModifiers'>;
  });
}
