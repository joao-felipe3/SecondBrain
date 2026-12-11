import { ADVENTURER_CLASS, type CharacterClass } from '../../gamification/rules/character-classes';

export type CombatFsmState = 'IDLE' | 'CHARGING' | 'FLOW_STATE' | 'INTERRUPTED';

export type EnergyRisk = 'normal' | 'medium' | 'high';

export const BASE_COMBAT_DPS = 1;
export const FLOW_DPS_MULTIPLIER = 5;
export const REGEN_GRACE_MINUTES = 10;
export const REGEN_HOURLY_RATE = 0.05;

/**
 * Calcula o limiar efetivo (em minutos) para atingir `FLOW_STATE`
 * considerando a classe metodológica e o nível de energia atual.
 */
export function effectiveFlowThresholdMinutes(
  characterClass: CharacterClass = ADVENTURER_CLASS,
  energyLevel = 60,
  unlockedSkillIds: string[] = [],
): number {
  let base = characterClass.flowThresholdMinutes;
  if (unlockedSkillIds.includes('focus_quick_flow')) {
    base = Math.max(5, base - 2);
  }
  if (energyLevel < 20) return base + 6;
  if (energyLevel < 40) return base + 4;
  return base;
}

/** Risco de interrupção associado ao nível de energia atual. */
export function energyInterruptionRisk(energyLevel = 60): EnergyRisk {
  if (energyLevel < 25) return 'high';
  if (energyLevel < 45) return 'medium';
  return 'normal';
}

/** Fator discreto de energia sobre o DPS (neutro = 1.0 entre 40 e 79). */
export function energyDpsFactor(energyLevel = 60): number {
  if (energyLevel < 25) return 0.8;
  if (energyLevel < 40) return 0.9;
  if (energyLevel >= 80) return 1.1;
  return 1;
}

/**
 * Calcula o DPS instantâneo para o estado atual da FSM, acoplado à `CharacterClass`
 * e à leitura de energia.
 */
export function computeCombatDps(
  state: CombatFsmState,
  characterClass: CharacterClass = ADVENTURER_CLASS,
  energyLevel = 60,
  unlockedSkillIds: string[] = [],
): number {
  if (state === 'IDLE' || state === 'INTERRUPTED') return 0;
  const factor = energyDpsFactor(energyLevel);
  if (state === 'CHARGING') {
    const blitz = unlockedSkillIds.includes('exec_blitz_opener') ? 1.15 : 1;
    return Number((BASE_COMBAT_DPS * characterClass.chargingDpsMultiplier * factor * blitz).toFixed(2));
  }
  return Number(
    (BASE_COMBAT_DPS * FLOW_DPS_MULTIPLIER * characterClass.flowDpsMultiplier * factor).toFixed(2),
  );
}

export interface FsmTransitionInput {
  active: boolean;
  interrupted?: boolean;
  elapsedFocusMinutes: number;
  characterClass?: CharacterClass;
  energyLevel?: number;
  unlockedSkillIds?: string[];
}

/**
 * Avalia de forma pura o próximo estado da FSM de combate:
 * `IDLE` -> `CHARGING` (0..threshold) -> `FLOW_STATE` (threshold+) | `INTERRUPTED`.
 */
export function evaluateFsmState(input: FsmTransitionInput): CombatFsmState {
  if (input.interrupted) return 'INTERRUPTED';
  if (!input.active) return 'IDLE';
  const cls = input.characterClass ?? ADVENTURER_CLASS;
  const threshold = effectiveFlowThresholdMinutes(cls, input.energyLevel ?? 60, input.unlockedSkillIds);
  if (input.elapsedFocusMinutes >= threshold) return 'FLOW_STATE';
  return 'CHARGING';
}

export interface BossRegenInput {
  currentHp: number;
  maxHp: number;
  interruptedAt: Date | string | null | undefined;
  now?: Date;
  characterClass?: CharacterClass;
}

export interface BossRegenResult {
  nextHp: number;
  regenAmount: number;
  applied: boolean;
  inactiveMinutes: number;
}

/**
 * Calcula `REGEN` do Boss após mais de 10 min em `INTERRUPTED`:
 * `min(Max_HP, Current_HP + Max_HP * 0.05 * Horas_Inativas * (1 - regenResistance))`.
 */
export function computeBossRegen(input: BossRegenInput): BossRegenResult {
  const maxHp = Math.max(1, Math.round(input.maxHp));
  const currentHp = Math.max(0, Math.min(maxHp, Math.round(input.currentHp)));
  if (!input.interruptedAt || currentHp <= 0 || currentHp >= maxHp) {
    return { nextHp: currentHp, regenAmount: 0, applied: false, inactiveMinutes: 0 };
  }

  const interruptedMs = new Date(input.interruptedAt).getTime();
  const nowMs = (input.now ?? new Date()).getTime();
  const inactiveMinutes = Math.max(0, (nowMs - interruptedMs) / 60_000);
  if (inactiveMinutes <= REGEN_GRACE_MINUTES) {
    return { nextHp: currentHp, regenAmount: 0, applied: false, inactiveMinutes };
  }

  const resistance = Math.min(1, Math.max(0, input.characterClass?.regenResistance ?? 0));
  const inactiveHours = inactiveMinutes / 60;
  const rawGain = maxHp * REGEN_HOURLY_RATE * inactiveHours * (1 - resistance);
  const regenAmount = Math.max(0, Math.round(rawGain));
  const nextHp = Math.min(maxHp, currentHp + regenAmount);
  return {
    nextHp,
    regenAmount: nextHp - currentHp,
    applied: nextHp > currentHp,
    inactiveMinutes,
  };
}
