import { addDays } from '../routine/routine.util';
import { diffDaysKeys, trainingMondayOf } from './training.rules';
import {
  MUSCLE_GROUPS,
  type ExerciseEvolutionPoint,
  type ExerciseLastMark,
  type ExerciseRecordStat,
  type MuscleGroup,
  type MuscleVolumeStat,
  type PainBodyArea,
  type PainSafetyGuidance,
  type PainSeverity,
  type ProgressionSuggestion,
  type WorkoutExerciseLogData,
  type WorkoutSetLogData,
} from './training.types';

export interface WorkoutRecordInput {
  id: string;
  date: string;
  weekStart: string;
  exercises: readonly WorkoutExerciseLogData[];
}

export interface PainLogInput {
  date: string;
  bodyArea: PainBodyArea;
  exerciseName: string | null;
  severity: PainSeverity;
}

const LOWER_COMPOUND_MUSCLES: ReadonlySet<MuscleGroup> = new Set(['quads', 'hamstrings', 'glutes']);

export const NON_DIAGNOSTIC_DISCLAIMER =
  'Este registro é apenas um diário de cuidado e não faz diagnóstico nem substitui avaliação de médico ou fisioterapeuta.';

export function normalizeExerciseKey(name: string, exerciseId?: string | null): string {
  if (exerciseId && exerciseId.trim()) return `id:${exerciseId.trim()}`;
  return `name:${name.trim().toLowerCase()}`;
}

export function parseTargetRepRange(targetReps: string): { min: number; max: number } {
  const match = /(\d+)\s*[-–a]\s*(\d+)/i.exec(targetReps);
  if (match) {
    const a = Math.max(1, Number(match[1]));
    const b = Math.max(a, Number(match[2]));
    return { min: a, max: b };
  }
  const single = /(\d+)/.exec(targetReps);
  if (single) {
    const val = Math.max(1, Number(single[1]));
    return { min: val, max: val };
  }
  return { min: 8, max: 12 };
}

/** Estimativa de 1RM pela fórmula de Epley (válida para séries entre 1 e 12 reps). */
export function estimateEpley1Rm(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return round1(weightKg);
  const capped = Math.min(reps, 12);
  return round1(weightKg * (1 + capped / 30));
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function roundHalfKg(val: number): number {
  return Math.round(val * 2) / 2;
}

function workingSetsOf(sets: readonly WorkoutSetLogData[]): WorkoutSetLogData[] {
  return sets.filter((s) => s.completed && !s.isWarmup && s.reps > 0);
}

function averageNullable(nums: readonly (number | null)[]): number | null {
  const valid = nums.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
  if (valid.length === 0) return null;
  return round1(valid.reduce((acc, n) => acc + n, 0) / valid.length);
}

function matchesExercise(
  ex: WorkoutExerciseLogData,
  targetId: string | null,
  targetName: string,
): boolean {
  if (targetId && ex.exerciseId && ex.exerciseId === targetId) return true;
  return ex.name.trim().toLowerCase() === targetName.trim().toLowerCase();
}

/** Extrai a última marca registrada para um exercício (Item 24). */
export function extractExerciseLastMark(
  target: { exerciseId: string | null; name: string },
  workoutsDesc: readonly WorkoutRecordInput[],
): ExerciseLastMark | null {
  for (const w of workoutsDesc) {
    const ex = w.exercises.find((item) => matchesExercise(item, target.exerciseId, target.name));
    if (!ex) continue;
    const work = workingSetsOf(ex.sets);
    if (work.length === 0) continue;

    const topWeightKg = Math.max(...work.map((s) => s.weightKg));
    const minReps = Math.min(...work.map((s) => s.reps));
    const maxReps = Math.max(...work.map((s) => s.reps));
    const avgRpe = averageNullable(work.map((s) => s.rpe));
    const avgRir = averageNullable(work.map((s) => s.rir));

    const repsText = minReps === maxReps ? `${maxReps}` : `${minReps}-${maxReps}`;
    const loadText = topWeightKg > 0 ? ` @ ${topWeightKg} kg` : ' (peso corporal)';
    const effortText = avgRpe !== null ? ` · RPE ${avgRpe}` : avgRir !== null ? ` · RIR ${avgRir}` : '';

    return {
      exerciseKey: normalizeExerciseKey(target.name, target.exerciseId),
      exerciseName: target.name,
      date: w.date,
      workingSets: work.length,
      topWeightKg,
      minReps,
      maxReps,
      avgRpe,
      avgRir,
      summary: `${work.length}×${repsText}${loadText}${effortText}`,
    };
  }
  return null;
}

/**
 * Calcula sugestão de progressão com regra 100% visível (Item 25).
 * Nunca força aumento: a pessoa aceita ou mantém na tela de sessão.
 */
export function buildProgressionSuggestion(params: {
  exerciseId: string | null;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string;
  isDeloadWeek: boolean;
  lastMark: ExerciseLastMark | null;
  recentPain: boolean;
}): ProgressionSuggestion {
  const key = normalizeExerciseKey(params.name, params.exerciseId);
  const { lastMark } = params;

  if (params.recentPain) {
    return {
      exerciseKey: key,
      exerciseName: params.name,
      action: 'hold_or_reduce',
      suggestedWeightKg:
        lastMark && lastMark.topWeightKg > 0 ? roundHalfKg(lastMark.topWeightKg * 0.9) : null,
      suggestedReps: params.targetReps,
      deltaKg: 0,
      ruleLabel: 'Cuidado ativo: dor registrada recentemente neste exercício',
      explanation:
        'Como houve dor ou desconforto recente neste exercício, não sugerimos aumentar carga. Prefira manter, reduzir ~10% ou usar um substituto confortável.',
      lastMark,
    };
  }

  if (params.isDeloadWeek) {
    const deloadWeight =
      lastMark && lastMark.topWeightKg > 0 ? roundHalfKg(lastMark.topWeightKg * 0.8) : null;
    return {
      exerciseKey: key,
      exerciseName: params.name,
      action: 'deload',
      suggestedWeightKg: deloadWeight,
      suggestedReps: params.targetReps,
      deltaKg: 0,
      ruleLabel: 'Semana leve (deload): reduzir volume (~60%) e carga (~80%)',
      explanation:
        'Seu mesociclo está em semana leve. Foque em técnica limpa (RPE ~6) e menos séries para consolidar a recuperação.',
      lastMark,
    };
  }

  if (!lastMark) {
    return {
      exerciseKey: key,
      exerciseName: params.name,
      action: 'hold',
      suggestedWeightKg: null,
      suggestedReps: params.targetReps,
      deltaKg: 0,
      ruleLabel: 'Primeira marca: definir carga base confortável',
      explanation: `Sem histórico anterior para ${params.name}. Escolha uma carga que permita completar ${params.targetReps} reps com técnica segura (RPE 7–8).`,
      lastMark: null,
    };
  }

  const range = parseTargetRepRange(params.targetReps);
  const effortComfortable =
    (lastMark.avgRpe === null || lastMark.avgRpe <= 8.5) &&
    (lastMark.avgRir === null || lastMark.avgRir >= 1.5);
  const hitTopAllSets = lastMark.minReps >= range.max && lastMark.workingSets >= params.targetSets;

  if (hitTopAllSets && effortComfortable) {
    if (lastMark.topWeightKg > 0) {
      const step = LOWER_COMPOUND_MUSCLES.has(params.muscleGroup) ? 5 : 2.5;
      const nextWeight = roundHalfKg(lastMark.topWeightKg + step);
      return {
        exerciseKey: key,
        exerciseName: params.name,
        action: 'increase_load',
        suggestedWeightKg: nextWeight,
        suggestedReps: `${range.min}-${range.max}`,
        deltaKg: step,
        ruleLabel: `Dupla progressão: bateu ${range.max} reps em todas as séries → +${step} kg`,
        explanation: `Na última sessão (${lastMark.summary}) você completou o topo da faixa (${range.max} reps) com esforço controlado. Sugestão: subir para ${nextWeight} kg voltando para ${range.min} reps.`,
        lastMark,
      };
    }
    return {
      exerciseKey: key,
      exerciseName: params.name,
      action: 'increase_reps',
      suggestedWeightKg: 0,
      suggestedReps: `${range.max + 1}`,
      deltaKg: 0,
      ruleLabel: `Progressão em peso corporal: bateu ${range.max} reps → tentar +1 rep`,
      explanation: `Você completou ${lastMark.summary} com folga. Sugestão: tentar ${range.max + 1} repetições mantendo a qualidade do movimento.`,
      lastMark,
    };
  }

  if (lastMark.minReps >= range.min && lastMark.minReps < range.max && effortComfortable) {
    const nextRep = Math.min(range.max, lastMark.minReps + 1);
    return {
      exerciseKey: key,
      exerciseName: params.name,
      action: 'increase_reps',
      suggestedWeightKg: lastMark.topWeightKg,
      suggestedReps: `${nextRep}`,
      deltaKg: 0,
      ruleLabel: `Dupla progressão: manter carga e buscar +1 rep (até ${range.max})`,
      explanation: `Na última sessão você fez ${lastMark.summary}. Mantenha ${lastMark.topWeightKg} kg e tente alcançar ${nextRep} reps antes de subir a carga.`,
      lastMark,
    };
  }

  return {
    exerciseKey: key,
    exerciseName: params.name,
    action: 'hold',
    suggestedWeightKg: lastMark.topWeightKg,
    suggestedReps: params.targetReps,
    deltaKg: 0,
    ruleLabel: 'Consolidar técnica e carga atual antes de progredir',
    explanation: `Última marca: ${lastMark.summary}. Mantenha a carga atual até completar todas as séries dentro da faixa (${params.targetReps}) com esforço controlado.`,
    lastMark,
  };
}

/** Calcula volume semanal por grupo muscular (séries, reps, tonelagem) + delta vs. semana anterior (Item 26). */
export function computeWeeklyMuscleVolume(
  workouts: readonly WorkoutRecordInput[],
  weekStartRaw: string,
): MuscleVolumeStat[] {
  const weekStart = trainingMondayOf(weekStartRaw);
  const prevWeekStart = addDays(weekStart, -7);

  const curr = new Map<MuscleGroup, { sets: number; reps: number; volumeKg: number }>();
  const prevSets = new Map<MuscleGroup, number>();

  for (const w of workouts) {
    const isCurrent = w.weekStart === weekStart;
    const isPrev = w.weekStart === prevWeekStart;
    if (!isCurrent && !isPrev) continue;

    for (const ex of w.exercises) {
      const work = workingSetsOf(ex.sets);
      if (work.length === 0) continue;
      if (isCurrent) {
        const entry = curr.get(ex.muscleGroup) ?? { sets: 0, reps: 0, volumeKg: 0 };
        entry.sets += work.length;
        for (const s of work) {
          entry.reps += s.reps;
          entry.volumeKg += s.reps * s.weightKg;
        }
        curr.set(ex.muscleGroup, entry);
      } else {
        prevSets.set(ex.muscleGroup, (prevSets.get(ex.muscleGroup) ?? 0) + work.length);
      }
    }
  }

  const out: MuscleVolumeStat[] = [];
  for (const mg of MUSCLE_GROUPS) {
    const c = curr.get(mg);
    const p = prevSets.get(mg) ?? 0;
    if (!c && p === 0) continue;
    const sets = c?.sets ?? 0;
    out.push({
      muscleGroup: mg,
      sets,
      reps: c?.reps ?? 0,
      volumeKg: Math.round(c?.volumeKg ?? 0),
      previousWeekSets: p,
      deltaSets: sets - p,
    });
  }
  return out.sort((a, b) => b.sets - a.sets);
}

/** Calcula recordes (PRs) e série temporal de evolução por exercício (Item 26). */
export function computeExerciseRecordsAndEvolution(
  workoutsAsc: readonly WorkoutRecordInput[],
): ExerciseRecordStat[] {
  const byKey = new Map<string, ExerciseRecordStat>();

  for (const w of workoutsAsc) {
    for (const ex of w.exercises) {
      const work = workingSetsOf(ex.sets);
      if (work.length === 0) continue;

      const key = normalizeExerciseKey(ex.name, ex.exerciseId);
      let topWeightKg = 0;
      let bestReps = 0;
      let bestSetVolumeKg = 0;
      let best1Rm = 0;
      let totalVolume = 0;

      for (const s of work) {
        if (s.weightKg > topWeightKg) topWeightKg = s.weightKg;
        if (s.reps > bestReps) bestReps = s.reps;
        const setVol = s.weightKg * s.reps;
        if (setVol > bestSetVolumeKg) bestSetVolumeKg = setVol;
        const e1rm = estimateEpley1Rm(s.weightKg, s.reps);
        if (e1rm > best1Rm) best1Rm = e1rm;
        totalVolume += setVol;
      }

      const point: ExerciseEvolutionPoint = {
        date: w.date,
        workoutId: w.id,
        topWeightKg,
        bestReps,
        estimated1RmKg: best1Rm,
        workingSets: work.length,
        volumeKg: Math.round(totalVolume),
        avgRpe: averageNullable(work.map((s) => s.rpe)),
      };

      const existing = byKey.get(key);
      if (!existing) {
        byKey.set(key, {
          exerciseKey: key,
          exerciseName: ex.name,
          muscleGroup: ex.muscleGroup,
          sessionsCount: 1,
          maxWeightKg: topWeightKg,
          maxWeightDate: w.date,
          bestSetVolumeKg: Math.round(bestSetVolumeKg),
          bestReps,
          estimated1RmKg: best1Rm,
          lastDate: w.date,
          history: [point],
        });
      } else {
        existing.sessionsCount += 1;
        existing.lastDate = w.date;
        if (topWeightKg >= existing.maxWeightKg) {
          existing.maxWeightKg = topWeightKg;
          existing.maxWeightDate = w.date;
        }
        if (bestSetVolumeKg > existing.bestSetVolumeKg) {
          existing.bestSetVolumeKg = Math.round(bestSetVolumeKg);
        }
        if (bestReps > existing.bestReps) existing.bestReps = bestReps;
        if (best1Rm > existing.estimated1RmKg) existing.estimated1RmKg = best1Rm;
        existing.history.push(point);
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => b.lastDate.localeCompare(a.lastDate));
}

/**
 * Avalia dor/desconforto de forma segura e SEM diagnóstico (Item 28).
 * Sugere trocar ou parar o exercício e procurar um profissional se for aguda ou persistente.
 */
export function evaluatePainSafety(
  entry: { date: string; bodyArea: PainBodyArea; severity: PainSeverity; exerciseName: string | null },
  allAreaLogs: readonly PainLogInput[],
  substitutes: readonly string[] = [],
): PainSafetyGuidance {
  const recentCount = allAreaLogs.filter((log) => {
    if (log.bodyArea !== entry.bodyArea) return false;
    const gap = Math.abs(diffDaysKeys(entry.date, log.date));
    return gap <= 14;
  }).length;

  const isPersistent = recentCount >= 2;
  const isSharp = entry.severity === 'sharp';

  if (isSharp || isPersistent) {
    return {
      level: 'seek_professional',
      headline: isSharp
        ? 'Pare este exercício imediatamente'
        : `Desconforto recorrente nesta região (${recentCount} registros nos últimos 14 dias)`,
      recommendation: isSharp
        ? 'Dor aguda é sinal de parar o movimento na hora. Não force a série e procure um médico ou fisioterapeuta antes de retomar esse padrão de carga.'
        : 'Como o desconforto tem se repetido nessa região, evite forçar o exercício e procure avaliação de um profissional de saúde (médico ou fisioterapeuta).',
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      suggestedSubstitutes: substitutes.slice(0, 4),
      recentOccurrencesIn14d: recentCount,
      recommendProfessional: true,
    };
  }

  if (entry.severity === 'moderate') {
    const swapHint =
      substitutes.length > 0
        ? `Você pode trocar por um substituto mais confortável (${substitutes.slice(0, 2).join(' ou ')}) ou encerrar o exercício hoje.`
        : 'Recomendamos reduzir a amplitude/carga, trocar por uma variação sem desconforto ou parar este exercício hoje.';
    return {
      level: 'stop_or_swap',
      headline: 'Considere trocar ou pausar o exercício',
      recommendation: `${swapHint} Se o desconforto persistir nos próximos treinos, procure um profissional de saúde.`,
      disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
      suggestedSubstitutes: substitutes.slice(0, 4),
      recentOccurrencesIn14d: recentCount,
      recommendProfessional: false,
    };
  }

  return {
    level: 'caution',
    headline: 'Desconforto leve registrado — observe a resposta do corpo',
    recommendation:
      'Mantenha carga controlada, capriche no aquecimento e interrompa o exercício se a sensação aumentar. Se voltar a aparecer, vale consultar um profissional.',
    disclaimer: NON_DIAGNOSTIC_DISCLAIMER,
    suggestedSubstitutes: substitutes.slice(0, 4),
    recentOccurrencesIn14d: recentCount,
    recommendProfessional: false,
  };
}
