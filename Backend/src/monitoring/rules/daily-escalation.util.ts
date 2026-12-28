import { addDays, localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { DOPAMINE_CATEGORY_IDS, type DopamineCategoryId } from './dopamine-sources.util';
import { DEFAULT_CONTRACT_APP_ACTION, type ContractAppAction } from './focus-contract.util';

/**
 * Escalada no dia (Fase 13, item 15; ADR-019): reincidências numa categoria endurecem a próxima intervenção
 * (`aviso -> bloqueio suave -> bloqueio duro`) e o nível volta ao padrão no dia seguinte. Desligada por padrão.
 */
export const ESCALATION_LEVELS = ['warn', 'soft', 'hard'] as const;
export type EscalationLevel = (typeof ESCALATION_LEVELS)[number];

export const ESCALATION_LEVEL_LABELS: Record<EscalationLevel, string> = {
  warn: 'Aviso',
  soft: 'Bloqueio suave',
  hard: 'Bloqueio duro',
};

/** Reincidências necessárias para passar de aviso para suave (1) e de suave para duro (2). */
export const SOFT_THRESHOLD = 1;
export const HARD_THRESHOLD = 2;

export interface GuardianEscalationConfig {
  /** Opt-in (ADR-019): nasce desligada. */
  enabled: boolean;
  /** Como agir com apps quando a categoria chega no bloqueio duro (nunca mata à força). */
  appAction: ContractAppAction;
}

export const DEFAULT_ESCALATION: GuardianEscalationConfig = {
  enabled: false,
  appAction: DEFAULT_CONTRACT_APP_ACTION,
};

export interface GuardianEscalationSyncView extends GuardianEscalationConfig {
  /** Dia local (`AAAA-MM-DD`): ao virar o dia, a contagem volta a zero. */
  day: string;
  /** Reincidências de hoje por categoria. */
  hits: Partial<Record<DopamineCategoryId, number>>;
  /** Emergência apertada hoje: libera a escalada dura até o fim do dia. */
  releasedToday: boolean;
}

export interface EscalationLogSample {
  dopamineCategory?: DopamineCategoryId | null;
  status: string;
  occurredAt: Date;
}

const VALID_CATEGORIES = new Set<string>(DOPAMINE_CATEGORY_IDS);
const REINCIDENCE_STATUSES = new Set<string>(['bypassed', 'snoozed']);

/** Qual nível vale agora para uma categoria a partir das reincidências de hoje. */
export function escalationLevelFor(hits: number, releasedToday = false): EscalationLevel {
  if (releasedToday || hits < SOFT_THRESHOLD) return 'warn';
  if (hits < HARD_THRESHOLD) return 'soft';
  return 'hard';
}

/** Início (inclusivo) e fim (exclusivo) de um dia local em UTC. */
export function localDayBounds(dayKey: string, tzOffsetMinutes: number): { start: Date; end: Date } {
  const offsetMs = normalizeTzOffset(tzOffsetMinutes) * 60_000;
  const startMs = Date.parse(`${dayKey}T00:00:00.000Z`) + offsetMs;
  const nextDayKey = addDays(dayKey, 1);
  const endMs = Date.parse(`${nextDayKey}T00:00:00.000Z`) + offsetMs;
  return { start: new Date(startMs), end: new Date(endMs) };
}

/** Soma só as reincidências (`bypassed` ou `snoozed`) registradas dentro do dia local `dayKey`. */
export function countDailyHits(
  logs: readonly EscalationLogSample[],
  dayKey: string,
  tzOffsetMinutes: number,
): Partial<Record<DopamineCategoryId, number>> {
  const tz = normalizeTzOffset(tzOffsetMinutes);
  const hits: Partial<Record<DopamineCategoryId, number>> = {};
  for (const log of logs) {
    if (!log.dopamineCategory || !VALID_CATEGORIES.has(log.dopamineCategory)) continue;
    if (!REINCIDENCE_STATUSES.has(log.status)) continue;
    if (localDayKey(log.occurredAt, tz) !== dayKey) continue;
    hits[log.dopamineCategory] = (hits[log.dopamineCategory] ?? 0) + 1;
  }
  return hits;
}
