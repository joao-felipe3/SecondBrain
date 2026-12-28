// Regras puras da Energia do dia (Fase 14, itens 3, 8, 9 e 10): orçamento da manhã, modo do dia, descanso e as
// interações entre vitais. Os números de balanceamento ficam todos em `DAY_ENERGY_TUNING`.
import { DURABILITY_TUNING, type SleepAnswer } from './durability-rules.util';
import { addDays } from './game-days.util';
import { VITAL_THRESHOLDS } from './vitals-view.util';
import type { RewardModifier } from './reward-modifiers';

export const DISPOSITIONS = ['low', 'normal', 'high'] as const;
export type Disposition = (typeof DISPOSITIONS)[number];

export const DAY_MODES = ['normal', 'berserk', 'survival'] as const;
export type DayMode = (typeof DAY_MODES)[number];

/** `accept` usa a capacidade extra do Berserk; `dismiss` recusa a oferta ou dispensa o Survival. */
export const DAY_CHOICES = ['accept', 'dismiss'] as const;
export type DayChoice = (typeof DAY_CHOICES)[number];

export const DAY_ENERGY_TUNING = {
  sleepWeight: 0.4,
  dispositionWeight: 0.6,
  disposition: { low: 30, normal: 60, high: 90 },
  /** Manhãs que entram na média recente, o mínimo para ela valer e a idade máxima de cada uma. */
  historySize: 7,
  minHistory: 3,
  historyMaxDays: 30,
  berserkFactor: 1.2,
  survivalFactor: 0.6,
  /** Abaixo disto não há Berserk, mesmo bem acima de uma média baixa. */
  berserkMinEnergy: 60,
  /** Durabilidade que sobe o teto do check-in (de 88 para 98). */
  highDurability: 80,
  durabilityBonus: 10,
  restedXpFactor: 1.5,
  /** Recuperação de HP com a Sanidade crítica: a tarefa dá 2 em vez de 3; o foco continua em 1. */
  criticalSanityHpFactor: 2 / 3,
} as const;

export interface DayEnergySettings {
  dayModesEnabled?: boolean;
  dayBerserkMargin?: number;
  daySurvivalMargin?: number;
  daySurvivalFloor?: number;
}

export interface MorningEnergy {
  day: string;
  level: number;
}

/** O que fica guardado do dia: a primeira leitura da manhã define o modo; as seguintes só mudam a Energia atual. */
export interface StoredDayEnergy extends MorningEnergy {
  source: 'checkin' | 'slider';
  sleep: SleepAnswer | null;
  disposition: Disposition | null;
  durabilityBonus: number;
  choice: DayChoice | null;
}

const clamp = (n: number) => Math.min(100, Math.max(0, Math.round(n)));

/** Energia do check-in: 40% sono e 60% disposição. A Durabilidade só soma (nunca tira). */
export function checkinEnergy(
  sleep: SleepAnswer,
  disposition: Disposition,
  durability: number | null = null,
): { level: number; durabilityBonus: number } {
  const t = DAY_ENERGY_TUNING;
  const base =
    DURABILITY_TUNING.sleep[sleep] * t.sleepWeight + t.disposition[disposition] * t.dispositionWeight;
  const durabilityBonus = durability !== null && durability >= t.highDurability ? t.durabilityBonus : 0;
  return { level: clamp(base + durabilityBonus), durabilityBonus };
}

/** O sono medido nas mesmas três respostas: 7 h ou mais é bem, 6 h ou mais é mais ou menos. */
export function measuredSleepAnswer(minutes: number): SleepAnswer {
  if (minutes >= 7 * 60) return 'good';
  return minutes >= 6 * 60 ? 'ok' : 'bad';
}

/** A resposta do sono a partir da nota guardada no pilar da Durabilidade. */
export function sleepAnswerOf(value: number): SleepAnswer {
  if (value >= DURABILITY_TUNING.sleep.good) return 'good';
  return value >= DURABILITY_TUNING.sleep.ok ? 'ok' : 'bad';
}

/** Média das últimas manhãs antes de `day`; `null` enquanto há poucas. */
export function recentAverage(history: readonly MorningEnergy[], day: string): number | null {
  const oldest = addDays(day, -DAY_ENERGY_TUNING.historyMaxDays);
  const recent = history
    .filter((m) => m.day < day && m.day >= oldest)
    .slice(-DAY_ENERGY_TUNING.historySize);
  if (recent.length < DAY_ENERGY_TUNING.minHistory) return null;
  return Math.round(recent.reduce((sum, m) => sum + m.level, 0) / recent.length);
}

/** Modo do dia: a leitura da manhã contra a média recente. Sem média, o dia é normal. */
export function dayMode(
  level: number,
  average: number | null,
  settings: DayEnergySettings = {},
): DayMode {
  if (settings.dayModesEnabled === false || average === null) return 'normal';
  const survivalMargin = settings.daySurvivalMargin ?? 15;
  // o piso protege quem está mal há dias e já puxou a própria média para baixo
  if (level < (settings.daySurvivalFloor ?? 40) || level <= average - survivalMargin) return 'survival';
  const rested = level >= DAY_ENERGY_TUNING.berserkMinEnergy;
  return rested && level >= average + (settings.dayBerserkMargin ?? 15) ? 'berserk' : 'normal';
}

/** Quanto da capacidade vale hoje: o Survival entra sozinho; o Berserk só depois do aceite. */
export function capacityFactor(mode: DayMode, choice: DayChoice | null): number {
  if (mode === 'survival') return choice === 'dismiss' ? 1 : DAY_ENERGY_TUNING.survivalFactor;
  if (mode === 'berserk') return choice === 'accept' ? DAY_ENERGY_TUNING.berserkFactor : 1;
  return 1;
}

/** Por que hoje pede missões leves (item 12). */
export type LightDayReason = 'survival' | 'sanity';

/** Survival não dispensado ou Sanidade crítica pedem leveza; `null` num dia comum. */
export function lightDayReason(
  day: { mode: DayMode; choice: DayChoice | null },
  sanity: number,
): LightDayReason | null {
  if (day.mode === 'survival' && day.choice !== 'dismiss') return 'survival';
  return sanity < VITAL_THRESHOLDS.sanity.critical ? 'sanity' : null;
}

/** Descansado: o dia que começou com sono "bem" rende mais XP. Dormir mal não tira nada (Q23 da Fase 9). */
export const restedXpModifier: RewardModifier = {
  id: 'rested-xp',
  applies: (ctx) => ctx.source === 'task-completed' || ctx.source === 'focus-session',
  apply: (reward) =>
    reward.xp > 0
      ? {
          ...reward,
          xp: Math.round(reward.xp * DAY_ENERGY_TUNING.restedXpFactor),
          explanation: [...reward.explanation, 'Descansado: sono bom rende +50% de XP'],
        }
      : reward,
};

/**
 * Sanidade crítica: recupera menos HP ao agir. É uma penalidade do pipeline único, então não se soma à da armadura
 * avariada, e nunca tira HP.
 */
export const criticalSanityModifier: RewardModifier = {
  id: 'sanity-critical',
  penaltyFactor: () => DAY_ENERGY_TUNING.criticalSanityHpFactor,
  applies: (ctx) => ctx.source === 'task-completed',
  apply: (reward, ctx) =>
    reward.hp > 0
      ? {
          ...reward,
          hp: Math.round(
            reward.hp * Number(ctx.facts?.penaltyFactor ?? DAY_ENERGY_TUNING.criticalSanityHpFactor),
          ),
          explanation: [...reward.explanation, 'Sanidade crítica: a vida volta mais devagar'],
        }
      : reward,
};
