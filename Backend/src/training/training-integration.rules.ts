import type {
  MicrocycleSessionData,
  TrainingSessionKind,
  TrainingWeekIntensity,
} from './training.types';

export interface AvoidDeepFocusWindow {
  startMinute: number;
  endMinute: number;
  label: string;
}

export interface TrainingDaySessionSummary {
  id: string;
  title: string;
  kind: TrainingSessionKind;
  intensity: TrainingWeekIntensity;
  plannedMinute: number;
  durationMinutes: number;
  status: string;
  reservedInRoutine: boolean;
}

export interface TrainingDayImpact {
  date: string;
  hasTraining: boolean;
  hasHeavyTraining: boolean;
  isRecoveryOrRestDay: boolean;
  isDeloadWeek: boolean;
  /** Minutos ocupados pelo treino + transição (30 min). */
  reservedMinutes: number;
  /** Minutos ainda não reservados como compromisso na Rotina Invisível. */
  unreservedMinutes: number;
  /** Custo estimado de Energia do dia (0 a 25). */
  energyCost: number;
  /** Fator aplicado à capacidade mental sugerida do dia (0.75 em treino pesado, 0.90 médio, 1.0 leve/descanso). */
  workCapacityFactor: number;
  /** Janela em que foco profundo deve ser evitado logo após treino pesado. */
  avoidDeepFocusWindow: AvoidDeepFocusWindow | null;
  guidance: string;
  sessions: TrainingDaySessionSummary[];
}

export interface LoggedWorkoutImpactInput {
  id: string;
  title: string;
  kind: TrainingSessionKind;
  durationMinutes: number;
  sessionRpe: number | null;
  finishedAt: string | null;
  microcycleSessionId: string | null;
}

export interface ComputeTrainingDayImpactInput {
  date: string;
  plannedSessions: readonly MicrocycleSessionData[];
  loggedWorkouts: readonly LoggedWorkoutImpactInput[];
  isDeloadWeek: boolean;
  /** O `getTimezoneOffset` do aparelho (180 em Brasília). */
  tzOffsetMinutes?: number;
}

const TRANSITION_BUFFER_MINUTES = 30;
const HEAVY_POST_WORKOUT_COOLDOWN_MINUTES = 90;

export function formatMinuteHm(minute: number): string {
  const clamped = Math.max(0, Math.min(24 * 60 - 1, Math.round(minute)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function classifyWorkoutIntensity(
  kind: TrainingSessionKind,
  durationMinutes: number,
  sessionRpe: number | null,
  plannedIntensity?: TrainingWeekIntensity,
): TrainingWeekIntensity {
  if (kind === 'recovery' || kind === 'mobility') return 'light';
  if (plannedIntensity === 'heavy') return 'heavy';
  if (typeof sessionRpe === 'number' && sessionRpe >= 8) return 'heavy';
  if (kind === 'strength' && durationMinutes >= 60) return 'heavy';
  if (plannedIntensity === 'light' || (typeof sessionRpe === 'number' && sessionRpe <= 5))
    return 'light';
  return 'medium';
}

export function estimateWorkoutEnergyCost(
  kind: TrainingSessionKind,
  durationMinutes: number,
  sessionRpe: number | null,
  plannedIntensity?: TrainingWeekIntensity,
): number {
  if (kind === 'recovery' || kind === 'mobility') return 0;
  const intensity = classifyWorkoutIntensity(kind, durationMinutes, sessionRpe, plannedIntensity);
  const base = intensity === 'heavy' ? 20 : intensity === 'medium' ? 12 : 6;
  const durationBonus = durationMinutes >= 75 ? 4 : durationMinutes >= 55 ? 2 : 0;
  return Math.min(25, Math.max(0, base + durationBonus));
}

/** O minuto local de um instante. Com fuso no texto (`Z` ou `+hh:mm`), converte pelo do aparelho. */
function isoMinuteOfDay(iso: string | null, tzOffsetMinutes: number): number {
  if (!iso) return 18 * 60;
  if (/(Z|[+-]\d{2}:?\d{2})$/.test(iso)) {
    const at = new Date(Date.parse(iso) - tzOffsetMinutes * 60_000);
    if (!Number.isNaN(at.getTime())) return at.getUTCHours() * 60 + at.getUTCMinutes();
  }
  const match = iso.match(/T(\d{2}):(\d{2})/);
  if (!match) return 18 * 60;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 18 * 60;
  return Math.max(0, Math.min(1439, h * 60 + m));
}

interface ImpactAccumulator {
  summaries: TrainingDaySessionSummary[];
  totalMinutes: number;
  unreservedMinutes: number;
  totalEnergyCost: number;
  hasHeavy: boolean;
  hasMedium: boolean;
  hasActiveWorkout: boolean;
  heavyEndMinute: number | null;
}

function addSessionImpact(
  acc: ImpactAccumulator,
  summary: TrainingDaySessionSummary,
  sessionRpe: number | null,
  plannedIntensity?: TrainingWeekIntensity,
): void {
  acc.summaries.push(summary);
  if (summary.kind === 'recovery' || summary.kind === 'mobility') return;

  acc.hasActiveWorkout = true;
  const blockMinutes = summary.durationMinutes + TRANSITION_BUFFER_MINUTES;
  acc.totalMinutes += blockMinutes;
  if (!summary.reservedInRoutine) acc.unreservedMinutes += blockMinutes;
  acc.totalEnergyCost += estimateWorkoutEnergyCost(
    summary.kind,
    summary.durationMinutes,
    sessionRpe,
    plannedIntensity,
  );
  if (summary.intensity === 'heavy') {
    acc.hasHeavy = true;
    const endMin = Math.min(23 * 60 + 30, summary.plannedMinute + summary.durationMinutes);
    acc.heavyEndMinute = acc.heavyEndMinute === null ? endMin : Math.max(acc.heavyEndMinute, endMin);
  } else if (summary.intensity === 'medium') {
    acc.hasMedium = true;
  }
}

function buildImpactGuidance(
  hasHeavy: boolean,
  hasMedium: boolean,
  hasActiveWorkout: boolean,
  isDeloadWeek: boolean,
): string {
  if (hasHeavy) {
    return 'Treino pesado hoje: capacidade de trabalho reduzida em 25% e foco profundo desaconselhado logo depois da sessão.';
  }
  if (hasMedium) {
    return 'Treino moderado hoje: tempo da sessão e transição descontados do dia, com leve ajuste de 10% no trabalho sugerido.';
  }
  if (hasActiveWorkout) {
    return 'Treino leve hoje: tempo reservado na capacidade do dia, com baixo impacto na Energia.';
  }
  if (isDeloadWeek) {
    return 'Semana leve (deload): aproveite a recuperação planejada como parte do seu ciclo.';
  }
  return 'Dia de descanso ou recuperação — capacidade mental livre e descanso valendo como parte do plano.';
}

/**
 * Calcula como o treino do dia ocupa capacidade e Energia (Fase 19, item 29).
 * Treino pesado reduz o trabalho sugerido (`workCapacityFactor = 0.75`) e protege
 * uma janela de 90 min após a sessão contra foco profundo.
 */
export function computeTrainingDayImpact(input: ComputeTrainingDayImpactInput): TrainingDayImpact {
  const activePlanned = input.plannedSessions.filter((s) => s.status !== 'skipped');
  const loggedBySessionId = new Map<string, LoggedWorkoutImpactInput>();
  const standaloneLogged: LoggedWorkoutImpactInput[] = [];

  for (const w of input.loggedWorkouts) {
    if (w.microcycleSessionId) loggedBySessionId.set(w.microcycleSessionId, w);
    else standaloneLogged.push(w);
  }

  const acc: ImpactAccumulator = {
    summaries: [],
    totalMinutes: 0,
    unreservedMinutes: 0,
    totalEnergyCost: 0,
    hasHeavy: false,
    hasMedium: false,
    hasActiveWorkout: false,
    heavyEndMinute: null,
  };

  for (const s of activePlanned) {
    const matchedLog = loggedBySessionId.get(s.id);
    const duration = matchedLog?.durationMinutes ?? s.durationMinutes;
    const effectiveIntensity = classifyWorkoutIntensity(
      s.kind,
      duration,
      matchedLog?.sessionRpe ?? null,
      s.intensity,
    );
    addSessionImpact(
      acc,
      {
        id: s.id,
        title: s.title,
        kind: s.kind,
        intensity: effectiveIntensity,
        plannedMinute: s.plannedMinute,
        durationMinutes: duration,
        status: matchedLog ? 'done' : s.status,
        reservedInRoutine: Boolean(s.routineCommitmentId),
      },
      matchedLog?.sessionRpe ?? null,
      s.intensity,
    );
  }

  for (const w of standaloneLogged) {
    const effectiveIntensity = classifyWorkoutIntensity(w.kind, w.durationMinutes, w.sessionRpe);
    const endMinute = isoMinuteOfDay(w.finishedAt, input.tzOffsetMinutes ?? 0);
    const startMinute = Math.max(0, endMinute - w.durationMinutes);
    addSessionImpact(
      acc,
      {
        id: w.id,
        title: w.title,
        kind: w.kind,
        intensity: effectiveIntensity,
        plannedMinute: startMinute,
        durationMinutes: w.durationMinutes,
        status: 'done',
        reservedInRoutine: false,
      },
      w.sessionRpe,
    );
  }

  const clampedEnergy = Math.min(25, acc.totalEnergyCost);
  const workCapacityFactor = acc.hasHeavy ? 0.75 : acc.hasMedium ? 0.9 : 1;

  let avoidDeepFocusWindow: AvoidDeepFocusWindow | null = null;
  if (acc.hasHeavy && acc.heavyEndMinute !== null) {
    const startMinute = acc.heavyEndMinute;
    const endMinute = Math.min(23 * 60 + 59, startMinute + HEAVY_POST_WORKOUT_COOLDOWN_MINUTES);
    avoidDeepFocusWindow = {
      startMinute,
      endMinute,
      label: `${formatMinuteHm(startMinute)}–${formatMinuteHm(endMinute)}: evite foco profundo logo após treino pesado; prefira tarefas leves ou recuperação.`,
    };
  }

  return {
    date: input.date,
    hasTraining: acc.hasActiveWorkout,
    hasHeavyTraining: acc.hasHeavy,
    isRecoveryOrRestDay: !acc.hasActiveWorkout,
    isDeloadWeek: input.isDeloadWeek,
    reservedMinutes: Math.min(240, acc.totalMinutes),
    unreservedMinutes: Math.min(240, acc.unreservedMinutes),
    energyCost: clampedEnergy,
    workCapacityFactor,
    avoidDeepFocusWindow,
    guidance: buildImpactGuidance(acc.hasHeavy, acc.hasMedium, acc.hasActiveWorkout, input.isDeloadWeek),
    sessions: acc.summaries,
  };
}
