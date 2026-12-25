// Regras puras da Durabilidade (Fase 9, Fatia 4): três pilares (Sono, Alimentação, Ordem), média móvel de 7 dias
// ignorando dias sem dado (menos a Ordem, que cai no dia sem Upkeep), penalidade abaixo de 40 em missões profundas e
// dívida de manutenção após 3 dias ruins.
import { TASK_PILLARS, type TaskPillar } from '../../tasks/domain/task.types';
import { addDays } from './game-days.util';
import { PENALTY_FLOOR, type RewardModifier } from './reward-modifiers';
import type { VitalSource } from './vitals';

export type Pillar = TaskPillar;
export const DURABILITY_PILLARS: readonly Pillar[] = TASK_PILLARS;

export const SIGNAL_SOURCES = ['manual', 'upkeep', 'health'] as const satisfies readonly VitalSource[];
export type SignalSource = (typeof SIGNAL_SOURCES)[number];

export const SLEEP_ANSWERS = ['good', 'ok', 'bad'] as const;
export type SleepAnswer = (typeof SLEEP_ANSWERS)[number];

export const FOOD_ANSWERS = ['ate', 'skipped'] as const;
export type FoodAnswer = (typeof FOOD_ANSWERS)[number];

export const DURABILITY_TUNING = {
  windowDays: 7,
  initialValue: 70,
  minDaysWithData: 3,
  damagedBelow: 40,
  penaltyFactor: 0.5,
  debtStreakDays: 3,
  upkeepSignal: 80,
  sleep: { good: 85, ok: 60, bad: 30 },
  food: { ate: 100, skipped: 30 },
  /** O que um dia sem nenhum Upkeep vale na Ordem. */
  idleOrder: 30,
  defaultDeepMinDifficulty: 3,
  defaultDeepMinPomodoros: 3,
} as const;

export interface DurabilitySignalPoint {
  pillar: Pillar;
  day: string;
  value: number;
  source?: SignalSource;
  /** Deduzido da falta de Upkeep, e não registrado: pesa na conta, mas não prova que houve dado no dia. */
  idle?: true;
}

export interface PillarStatus {
  value: number;
  calibrating: boolean;
  daysWithData: number;
}

export interface DurabilitySnapshot {
  value: number;
  pillars: Record<Pillar, PillarStatus>;
  damaged: boolean;
}

export interface DeepMissionThresholds {
  deepMissionMinDifficulty?: number | null;
  deepMissionMinPomodoros?: number | null;
}

export interface MaintenanceStatus {
  debt: boolean;
  weakestPillars: Pillar[];
  noDataDays: number | null;
}

/** Maior valor entre os sinais de um mesmo pilar no mesmo dia (Q22: repetir Upkeep não infla). */
export function dayValue(signalsOfDay: ReadonlyArray<{ value: number }>): number | null {
  if (!signalsOfDay.length) return null;
  let max = -Infinity;
  for (const s of signalsOfDay) {
    const v = Number(s.value);
    if (Number.isFinite(v) && v > max) max = v;
  }
  return max === -Infinity ? null : Math.min(100, Math.max(0, max));
}

/** A nota de Alimentação do dia: a média das refeições respondidas. `null`: nenhuma. */
export function foodDayValue({ ate, skipped }: { ate: number; skipped: number }): number | null {
  const total = ate + skipped;
  if (!total) return null;
  const { food } = DURABILITY_TUNING;
  return Math.round((ate * food.ate + skipped * food.skipped) / total);
}

/**
 * Os dias entre `from` e `to` (incluídos) em que a Ordem cai: nenhum Upkeep, de pilar algum, e nenhum outro sinal de
 * Ordem. `excused`: ausência, ou dias em que o app nem foi aberto.
 */
export function idleOrderDays(
  signals: readonly DurabilitySignalPoint[],
  from: string,
  to: string,
  excused: (day: string) => boolean = () => false,
): DurabilitySignalPoint[] {
  const cared = new Set(
    signals.filter((s) => s.source === 'upkeep' || s.pillar === 'order').map((s) => s.day),
  );
  const idle: DurabilitySignalPoint[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    if (cared.has(day) || excused(day)) continue;
    idle.push({ pillar: 'order', day, value: DURABILITY_TUNING.idleOrder, idle: true });
  }
  return idle;
}

/** Valor de um pilar em `day`: média dos dias com dado na janela de 7 dias (70 enquanto houver < 3 dias). */
export function pillarValue(
  signals: ReadonlyArray<{ day: string; value: number }>,
  day: string,
  forgivenFrom?: string | null,
): PillarStatus {
  const windowStart = addDays(day, -(DURABILITY_TUNING.windowDays - 1));
  const minDay = forgivenFrom && forgivenFrom > windowStart ? forgivenFrom : windowStart;

  const byDay = new Map<string, number>();
  for (const s of signals) {
    if (s.day < minDay || s.day > day) continue;
    const v = Number(s.value);
    if (!Number.isFinite(v)) continue;
    const clamped = Math.min(100, Math.max(0, v));
    const prev = byDay.get(s.day);
    if (prev === undefined || clamped > prev) byDay.set(s.day, clamped);
  }

  const daysWithData = byDay.size;
  if (daysWithData < DURABILITY_TUNING.minDaysWithData) {
    return { value: DURABILITY_TUNING.initialValue, calibrating: true, daysWithData };
  }

  let sum = 0;
  for (const v of byDay.values()) sum += v;
  return {
    value: Math.round(sum / daysWithData),
    calibrating: false,
    daysWithData,
  };
}

/** Durabilidade total em `day` = média dos três pilares; abaixo de 40 fica avariada. */
export function durabilityOn(
  signals: readonly DurabilitySignalPoint[],
  day: string,
  forgivenFrom?: string | null,
): DurabilitySnapshot {
  const byPillar: Record<Pillar, DurabilitySignalPoint[]> = { sleep: [], food: [], order: [] };
  for (const s of signals) {
    if (s.pillar in byPillar) byPillar[s.pillar].push(s);
  }

  const sleep = pillarValue(byPillar.sleep, day, forgivenFrom);
  const food = pillarValue(byPillar.food, day, forgivenFrom);
  const order = pillarValue(byPillar.order, day, forgivenFrom);
  const value = Math.round((sleep.value + food.value + order.value) / 3);

  return {
    value,
    pillars: { sleep, food, order },
    damaged: value < DURABILITY_TUNING.damagedBelow,
  };
}

/** Missão profunda (Q29): Quest (nunca Upkeep) com dificuldade ≥ 3 ou ≥ 3 pomodoros planejados (configurável). */
export function isDeepMission(
  facts: Record<string, unknown> | undefined,
  thresholds: DeepMissionThresholds = {},
): boolean {
  if (!facts) return false;
  if (facts.taskKind === 'upkeep' || facts.kind === 'upkeep') return false;
  const minDiff = Number(
    thresholds.deepMissionMinDifficulty ?? DURABILITY_TUNING.defaultDeepMinDifficulty,
  );
  const minPomos = Number(
    thresholds.deepMissionMinPomodoros ?? DURABILITY_TUNING.defaultDeepMinPomodoros,
  );
  const diff = Number(facts.difficulty ?? 0);
  const planned = Number(facts.pomodorosPlanned ?? 0);
  return diff >= minDiff || planned >= minPomos;
}

/**
 * Penalidade de armadura avariada (Q19): −50% de XP só em missões profundas (e Bloco Maker). Nunca reduz moedas,
 * nunca reduz HP e nunca afeta Upkeep.
 */
export function durabilityPenaltyModifier(thresholds: DeepMissionThresholds = {}): RewardModifier {
  return {
    id: 'durability',
    penaltyFactor: () => DURABILITY_TUNING.penaltyFactor,
    applies: (ctx) => {
      if (ctx.source === 'task-completed') return isDeepMission(ctx.facts, thresholds);
      if (ctx.source === 'focus-session') return ctx.facts?.kind === 'maker';
      return false;
    },
    apply: (reward, ctx) => {
      const factor = Math.max(
        PENALTY_FLOOR,
        Number(ctx.facts?.penaltyFactor ?? DURABILITY_TUNING.penaltyFactor),
      );
      return {
        ...reward,
        xp: Math.round(reward.xp * factor),
        explanation: [
          ...reward.explanation,
          'Armadura avariada (Durabilidade abaixo de 40): −50% de XP nesta missão profunda',
        ],
      };
    },
  };
}

/**
 * Dívida de manutenção (Q24): após 3 dias seguidos abaixo de 40 COM dados reais em cada dia, aciona dívida nos
 * pilares mais fracos. Se não houver nenhum dado nos últimos 3 dias, devolve apenas o lembrete sem dados.
 */
export function maintenanceStatus(
  signals: readonly DurabilitySignalPoint[],
  today: string,
  forgivenFrom?: string | null,
): MaintenanceStatus {
  const days = [addDays(today, -2), addDays(today, -1), today];
  const validSignals = forgivenFrom ? signals.filter((s) => s.day >= forgivenFrom) : signals;

  const daysWithAnyData = new Set(
    validSignals.filter((s) => !s.idle && days.includes(s.day)).map((s) => s.day),
  );
  if (daysWithAnyData.size === 0) {
    return { debt: false, weakestPillars: [], noDataDays: DURABILITY_TUNING.debtStreakDays };
  }

  const allThreeHaveData = days.every((d) => daysWithAnyData.has(d));
  if (!allThreeHaveData) {
    return { debt: false, weakestPillars: [], noDataDays: null };
  }

  const allThreeDamaged = days.every((d) => durabilityOn(validSignals, d, forgivenFrom).damaged);
  if (!allThreeDamaged) {
    return { debt: false, weakestPillars: [], noDataDays: null };
  }

  const latest = durabilityOn(validSignals, today, forgivenFrom);
  const sorted = [...DURABILITY_PILLARS].sort(
    (a, b) => latest.pillars[a].value - latest.pillars[b].value,
  );
  // 2 pilares mais baixos, ou 3 se houver empate no segundo lugar
  const secondVal = latest.pillars[sorted[1]].value;
  const weakestPillars = latest.pillars[sorted[2]].value === secondVal ? sorted : sorted.slice(0, 2);

  return { debt: true, weakestPillars, noDataDays: null };
}
