// Regras puras da pressão sobre a Sanidade (Fase 14, item 13): foco longo sem pausa e check-in opcional de estresse.
// Prazos e interrupções já cobram em outro lugar (ADR-023): aqui eles só são lidos, no resumo.
import type { VitalCause } from './vitals';

export const PRESSURE_TUNING = {
  /** Sanidade que sai em cada etapa do foco sem pausa, a duração de uma etapa e o máximo por sequência. */
  longFocusDrain: 5,
  longFocusStepMinutes: 30,
  longFocusMaxSteps: 3,
  /** Intervalo que já conta como pausa (a menor pausa curta do pomodoro). */
  breakMinutes: 3,
  /** Sessão reenviada muito depois de terminar não cobra: o passado não volta. */
  maxAgeHours: 12,
  stressDrain: 10,
  calmRestore: 5,
  /** Um check-in de estresse por período do dia. */
  stressPeriodHours: 6,
} as const;

export const FOCUS_KINDS = ['focus', 'sprint', 'maker'] as const;

export interface FocusSpan {
  kind: string;
  startedAt: Date;
  endedAt: Date;
  actualSeconds: number;
}

export interface FocusStretch {
  startedAt: Date;
  minutes: number;
  /** Quanto a sequência já tinha antes da última sessão. */
  minutesBefore: number;
}

const MINUTE = 60_000;

/**
 * A sequência de foco sem pausa que termina na última sessão. A pausa é um intervalo entre sessões ou o relógio parado
 * dentro de uma: como não dá para saber em que ponto ele parou, essa sessão recomeça a conta sem contar.
 */
export function focusStretch(sessions: readonly FocusSpan[]): FocusStretch | null {
  const seen = new Set<string>();
  const ordered = [...sessions]
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime())
    // a fila de reenvio pode ter gravado a mesma sessão duas vezes
    .filter((s) => {
      const key = `${s.kind}:${s.startedAt.getTime()}`;
      return seen.has(key) ? false : !!seen.add(key);
    });
  const pause = PRESSURE_TUNING.breakMinutes * MINUTE;
  let startedAt: Date | null = null;
  let minutes = 0;
  let minutesBefore = 0;
  let lastEnd = 0;
  for (const s of ordered) {
    const stopped = s.endedAt.getTime() - s.startedAt.getTime() - s.actualSeconds * 1000;
    if (s.startedAt.getTime() - lastEnd >= pause) startedAt = null;
    lastEnd = s.endedAt.getTime();
    if (stopped >= pause) {
      startedAt = null;
      continue;
    }
    minutesBefore = startedAt ? minutes : 0;
    minutes = minutesBefore + s.actualSeconds / 60;
    startedAt ??= s.startedAt;
  }
  return startedAt && { startedAt, minutes, minutesBefore };
}

/** Quantas etapas de cobrança um foco sem pausa já alcançou: a primeira ao passar do limite, depois a cada 30 min. */
export function longFocusSteps(minutes: number, limitMinutes: number): number {
  const over = minutes - limitMinutes;
  if (over <= 0) return 0;
  return Math.min(
    PRESSURE_TUNING.longFocusMaxSteps,
    Math.ceil(over / PRESSURE_TUNING.longFocusStepMinutes),
  );
}

export const STRESS_LEVELS = ['calm', 'normal', 'high'] as const;
export type StressLevel = (typeof STRESS_LEVELS)[number];

export interface StoredStress {
  period: string;
  level: StressLevel;
  at: string;
}

/** O período do dia local, em blocos de 6 h, e a hora em que o próximo começa. */
export function stressPeriod(now: Date, tzOffsetMinutes: number): { key: string; nextHour: number } {
  const local = new Date(now.getTime() - tzOffsetMinutes * MINUTE);
  const index = Math.floor(local.getUTCHours() / PRESSURE_TUNING.stressPeriodHours);
  return {
    key: `${local.toISOString().slice(0, 10)}:${index}`,
    nextHour: ((index + 1) * PRESSURE_TUNING.stressPeriodHours) % 24,
  };
}

export interface PressureItem {
  cause: VitalCause;
  count: number;
  /** Total que saiu da Sanidade, sempre negativo. */
  delta: number;
}

/** O que tirou Sanidade na janela, por causa, da maior perda para a menor. Só lê o que já foi cobrado. */
export function pressureSummary(
  events: ReadonlyArray<{ cause: VitalCause; delta: number }>,
): PressureItem[] {
  const byCause = new Map<VitalCause, PressureItem>();
  for (const { cause, delta } of events) {
    if (delta >= 0) continue;
    const item = byCause.get(cause) ?? { cause, count: 0, delta: 0 };
    byCause.set(cause, { cause, count: item.count + 1, delta: item.delta + delta });
  }
  return [...byCause.values()].sort((a, b) => a.delta - b.delta);
}
