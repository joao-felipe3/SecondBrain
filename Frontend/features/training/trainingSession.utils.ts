import { getCurrentInstance, onUnmounted, ref } from 'vue';
import { newLocalId } from '~/composables/offline/outbox';
import { phoneHealth, usePhoneHealth, usesMetric } from '~/composables/utils/phoneHealth';
import { todayDateKeyLocal } from '~/features/home/kitchen.types';
import type {
  ActiveWorkoutDraft,
  CardioZone,
  ExerciseItem,
  MicrocycleSession,
  ProgressionSuggestion,
  WorkoutExerciseLog,
  WorkoutSetLog,
} from './training.types';

export const ACTIVE_WORKOUT_DRAFT_KEY = 'secondbrain:training:active-session';
const FIT3_AGE_KEY = 'sb-health-age';

export interface Fit3CardioSummary {
  avgHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  steps: number | null;
  zone: CardioZone | null;
  samplesCount: number;
}

/** Calcula zona cardíaca (Z1–Z5) quando a idade opcional foi informada localmente (ADR-049). */
export function inferCardioZone(avgHr: number | null, age: number | null): CardioZone | null {
  if (!avgHr || !age || age < 12 || age > 100) return null;
  const maxHr = 220 - age;
  const pct = avgHr / maxHr;
  if (pct < 0.6) return 'z1';
  if (pct < 0.7) return 'z2';
  if (pct < 0.8) return 'z3';
  if (pct < 0.9) return 'z4';
  return 'z5';
}

/** Resume leituras de batimento e passos da Fit3 (Health Connect) para preencher o registro de cardio. */
export function summarizeFit3Cardio(
  heartSamples: readonly [number, number][] | undefined,
  steps: number | null | undefined,
  age: number | null = null,
): Fit3CardioSummary {
  const valid = (heartSamples ?? []).filter(
    ([, bpm]) => Number.isFinite(bpm) && bpm >= 30 && bpm <= 240,
  );
  if (valid.length === 0) {
    return {
      avgHeartRateBpm: null,
      maxHeartRateBpm: null,
      steps: typeof steps === 'number' ? Math.max(0, Math.round(steps)) : null,
      zone: null,
      samplesCount: 0,
    };
  }
  const sum = valid.reduce((acc, [, bpm]) => acc + bpm, 0);
  const avgHeartRateBpm = Math.round(sum / valid.length);
  const maxHeartRateBpm = Math.max(...valid.map(([, bpm]) => Math.round(bpm)));
  return {
    avgHeartRateBpm,
    maxHeartRateBpm,
    steps: typeof steps === 'number' ? Math.max(0, Math.round(steps)) : null,
    zone: inferCardioZone(avgHeartRateBpm, age),
    samplesCount: valid.length,
  };
}

export function readLocalAge(): number | null {
  try {
    const raw = window.localStorage.getItem(FIT3_AGE_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 12 && n <= 100 ? Math.round(n) : null;
  } catch {
    return null;
  }
}

export async function readFit3WindowSamples(durationMinutes: number): Promise<Fit3CardioSummary | null> {
  const health = phoneHealth();
  if (!health) return null;
  const age = readLocalAge();
  if (health.between) {
    const to = new Date();
    const from = new Date(to.getTime() - Math.max(5, durationMinutes) * 60_000);
    const res = await health.between({ from: from.toISOString(), to: to.toISOString() });
    const heart = usesMetric('heart') ? res.heart : [];
    const steps = usesMetric('steps') ? res.steps : null;
    return summarizeFit3Cardio(heart, steps, age);
  }
  const { reading, sync } = usePhoneHealth();
  if (!reading.value) await sync();
  return summarizeFit3Cardio(reading.value?.heart, reading.value?.steps, age);
}

export function parseFirstRep(targetReps: string): number {
  const m = /(\d+)/.exec(targetReps);
  return m ? Math.max(1, Number(m[1])) : 10;
}

export function buildInitialSets(
  targetSets: number,
  targetReps: string,
  restSeconds: number,
): WorkoutSetLog[] {
  const reps = parseFirstRep(targetReps);
  return Array.from({ length: Math.max(1, targetSets) }, (_, i) => ({
    setNumber: i + 1,
    reps,
    weightKg: 0,
    rpe: null,
    rir: null,
    restSeconds,
    completed: false,
    isWarmup: false,
    notes: '',
  }));
}

export function buildCatalogExerciseLog(ex: ExerciseItem): WorkoutExerciseLog {
  return {
    exerciseId: ex.id,
    name: ex.name,
    muscleGroup: ex.muscleGroup,
    targetSets: 3,
    targetReps: ex.isCardio ? '20 min' : '8-12',
    restSeconds: 90,
    substitutedFrom: null,
    progressionDecision: 'pending',
    sets: buildInitialSets(3, '8-12', 90),
    notes: '',
  };
}

export function buildPlannedDraft(session: MicrocycleSession, weekStart: string): ActiveWorkoutDraft {
  return {
    clientId: newLocalId(),
    title: session.title,
    date: todayDateKeyLocal(),
    kind: session.kind,
    microcycleWeekStart: weekStart,
    microcycleSessionId: session.id,
    startedAt: new Date().toISOString(),
    sessionRpe: null,
    exercises: session.plannedExercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      targetSets: ex.targetSets,
      targetReps: ex.targetReps,
      restSeconds: ex.restSeconds,
      substitutedFrom: null,
      progressionDecision: 'pending',
      sets: buildInitialSets(ex.targetSets, ex.targetReps, ex.restSeconds),
      notes: ex.notes,
    })),
    cardio: null,
    notes: session.notes,
  };
}

export function buildFreestyleDraft(title: string, seedExercises: ExerciseItem[]): ActiveWorkoutDraft {
  return {
    clientId: newLocalId(),
    title,
    date: todayDateKeyLocal(),
    kind: 'hypertrophy',
    microcycleWeekStart: null,
    microcycleSessionId: null,
    startedAt: new Date().toISOString(),
    sessionRpe: null,
    exercises: seedExercises.slice(0, 1).map(buildCatalogExerciseLog),
    cardio: null,
    notes: '',
  };
}

export function applyProgressionSuggestion(
  ex: WorkoutExerciseLog,
  sug: ProgressionSuggestion,
): WorkoutExerciseLog {
  const nextReps = sug.suggestedReps ? parseFirstRep(sug.suggestedReps) : null;
  return {
    ...ex,
    progressionDecision: 'accepted',
    sets: ex.sets.map((st) =>
      st.completed
        ? st
        : {
            ...st,
            weightKg: sug.suggestedWeightKg !== null ? sug.suggestedWeightKg : st.weightKg,
            reps: nextReps !== null ? nextReps : st.reps,
          },
    ),
  };
}

export function loadSavedDraft(): ActiveWorkoutDraft | null {
  try {
    const raw = window.localStorage.getItem(ACTIVE_WORKOUT_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveWorkoutDraft;
    if (parsed && typeof parsed.title === 'string' && Array.isArray(parsed.exercises)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function persistDraft(draft: ActiveWorkoutDraft | null): void {
  try {
    if (!draft) window.localStorage.removeItem(ACTIVE_WORKOUT_DRAFT_KEY);
    else window.localStorage.setItem(ACTIVE_WORKOUT_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // sem localStorage: mantém em memória
  }
}

/** A próxima série de um exercício, com a carga e as repetições da última. */
export function buildNextSet(ex: WorkoutExerciseLog): WorkoutSetLog {
  const prev = ex.sets[ex.sets.length - 1];
  return {
    setNumber: ex.sets.length + 1,
    reps: prev?.reps ?? 10,
    weightKg: prev?.weightKg ?? 0,
    rpe: null,
    rir: null,
    restSeconds: ex.restSeconds,
    completed: false,
    isWarmup: false,
    notes: '',
  };
}

/** Cronômetro de descanso reutilizável para sessões de treino na academia. */
export function useTrainingRestTimer() {
  const restTotalSec = ref(0);
  const restRemainingSec = ref(0);
  let restTimer: ReturnType<typeof setInterval> | null = null;
  // a hora em que o descanso acaba: com o celular bloqueado os segundos param de ser contados, e a hora não
  let restEndsAt = 0;

  function clearRestTimer() {
    if (!restTimer) return;
    clearInterval(restTimer);
    restTimer = null;
  }

  function startRest(seconds: number) {
    clearRestTimer();
    const safe = Math.max(5, Math.min(600, Math.round(seconds)));
    restTotalSec.value = safe;
    restRemainingSec.value = safe;
    restEndsAt = Date.now() + safe * 1000;
    restTimer = setInterval(() => {
      restRemainingSec.value = Math.max(0, Math.round((restEndsAt - Date.now()) / 1000));
      if (restRemainingSec.value === 0) clearRestTimer();
    }, 1000);
  }

  function addRestSeconds(delta: number) {
    const next = Math.max(0, restRemainingSec.value + delta);
    restRemainingSec.value = next;
    restEndsAt = Date.now() + next * 1000;
    if (next > restTotalSec.value) restTotalSec.value = next;
    if (next === 0) clearRestTimer();
  }

  function skipRest() {
    restRemainingSec.value = 0;
    restTotalSec.value = 0;
    clearRestTimer();
  }

  if (getCurrentInstance()) onUnmounted(clearRestTimer);
  return { restTotalSec, restRemainingSec, startRest, addRestSeconds, skipRest };
}
