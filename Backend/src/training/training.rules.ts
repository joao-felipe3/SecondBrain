import { addDays, buildDayBudget, isDayKey, type RoutineBlockData } from '../routine/routine.util';
import type {
  MesocycleData,
  MesocycleFocus,
  MesocycleWeekPlan,
  MicrocycleSessionData,
  MuscleGroup,
  TrainingWeekIntensity,
} from './training.types';

const DAY_MS = 86_400_000;

export function trainingMondayOf(dateKey?: string): string {
  const today = new Date().toISOString().slice(0, 10);
  const safe = dateKey && isDayKey(dateKey) ? dateKey : today;
  const dow = new Date(`${safe}T12:00:00.000Z`).getUTCDay();
  const offset = dow === 0 ? -6 : 1 - dow;
  return addDays(safe, offset);
}

export function trainingDayOfWeek(dateKey: string): number {
  return new Date(`${dateKey}T12:00:00.000Z`).getUTCDay();
}

export function diffDaysKeys(a: string, b: string): number {
  const msA = Date.parse(`${a}T12:00:00.000Z`);
  const msB = Date.parse(`${b}T12:00:00.000Z`);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return 0;
  return Math.round((msA - msB) / DAY_MS);
}

export function formatClock(minute: number): string {
  const safe = Math.max(0, Math.min(1439, Math.round(minute)));
  return `${String(Math.floor(safe / 60)).padStart(2, '0')}:${String(safe % 60).padStart(2, '0')}`;
}

export function normalizeStringList(items: readonly string[] | undefined, max = 25): string[] {
  if (!items?.length) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const clean = String(raw ?? '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean.slice(0, 80));
    if (out.length >= max) break;
  }
  return out;
}

/**
 * Gera as semanas planejadas de um mesociclo com ondas de volume/intensidade
 * e semana leve (deload) automática (Item 21, alinhado à ADR-046).
 */
export function buildMesocycleWeeks(
  startDate: string,
  weeksCount: number,
  focus: MesocycleFocus,
  targetSessions = 3,
  includeDeload = true,
): MesocycleWeekPlan[] {
  const monday = trainingMondayOf(startDate);
  const clamped = Math.max(1, Math.min(12, Math.round(weeksCount)));
  const sessions = Math.max(1, Math.min(10, Math.round(targetSessions)));
  const weeks: MesocycleWeekPlan[] = [];

  for (let i = 0; i < clamped; i += 1) {
    const weekNumber = i + 1;
    const weekStart = addDays(monday, i * 7);
    const isDeloadWeek =
      focus === 'deload' ||
      (includeDeload && clamped >= 3 && (weekNumber === clamped || weekNumber % 4 === 0));

    let intensity: TrainingWeekIntensity = 'medium';
    let volumePercent = 100;
    let targetRpe = 7.5;
    let notes = '';

    if (isDeloadWeek) {
      intensity = 'light';
      volumePercent = 60;
      targetRpe = 6;
      notes = 'Semana leve (deload): reduzir volume e priorizar técnica e recuperação.';
    } else if (weekNumber === clamped - 1 || (weekNumber % 4 === 3 && clamped >= 4)) {
      intensity = 'heavy';
      volumePercent = 115;
      targetRpe = 8.5;
      notes = 'Semana de pico do bloco: maior volume/intensidade antes da semana leve.';
    } else if (weekNumber === 1) {
      intensity = 'medium';
      volumePercent = 90;
      targetRpe = 7;
      notes = 'Semana de adaptação ao foco do mesociclo.';
    } else {
      intensity = 'medium';
      volumePercent = 100;
      targetRpe = 7.5;
      notes = 'Progressão estável de volume e técnica.';
    }

    weeks.push({
      weekNumber,
      weekStart,
      intensity,
      volumePercent,
      targetSessions: isDeloadWeek ? Math.max(2, sessions - 1) : sessions,
      targetRpe,
      isDeload: isDeloadWeek,
      notes,
    });
  }

  return weeks;
}

export interface ActiveCycleContext {
  macrocycleId: string;
  macrocycleTitle: string;
  mesocycleId: string;
  mesocycleTitle: string;
  focus: MesocycleFocus;
  week: MesocycleWeekPlan;
}

/** Localiza qual mesociclo e semana planejada cobrem `weekStart`. */
export function findMesocycleWeekForDate(
  macro: { id: string; title: string; mesocycles: readonly MesocycleData[] } | null,
  weekStart: string,
): ActiveCycleContext | null {
  if (!macro) return null;
  const monday = trainingMondayOf(weekStart);
  for (const meso of macro.mesocycles) {
    for (const week of meso.weeks) {
      if (week.weekStart === monday) {
        return {
          macrocycleId: macro.id,
          macrocycleTitle: macro.title,
          mesocycleId: meso.id,
          mesocycleTitle: meso.title,
          focus: meso.focus,
          week,
        };
      }
    }
  }
  return null;
}

/**
 * Encontra o melhor horário do dia para encaixar uma sessão de treino na Rotina Invisível (Item 22).
 * Prioriza um bloco de tipo `workout` existente; senão escolhe a janela livre compatível.
 */
export function findBestTrainingSlotInRoutine(
  date: string,
  durationMinutes: number,
  routineBlocks: readonly RoutineBlockData[],
  commitments: readonly { name: string; date: string; startMinute: number; durationMinutes: number }[],
): { plannedMinute: number; routineHint: string | null } {
  const dow = trainingDayOfWeek(date);
  const workoutBlock = routineBlocks.find(
    (b) =>
      b.kind === 'workout' &&
      (b.onlyOn ? b.onlyOn === date : b.daysOfWeek.includes(dow)) &&
      !b.exceptions?.includes(date),
  );
  if (workoutBlock) {
    return {
      plannedMinute: workoutBlock.startMinute,
      routineHint: `Bloco "${workoutBlock.name}" (${formatClock(workoutBlock.startMinute)} · ${workoutBlock.durationMinutes} min)`,
    };
  }

  const allBlocks: RoutineBlockData[] = [
    ...routineBlocks,
    ...commitments.map((c, i) => ({
      id: `c-${i}`,
      name: c.name,
      kind: 'other' as const,
      daysOfWeek: [],
      startMinute: c.startMinute,
      durationMinutes: c.durationMinutes,
      onlyOn: c.date,
    })),
  ];

  const budget = buildDayBudget(allBlocks, date);
  const fitting = budget.windows.filter((w) => w.minutes >= durationMinutes);
  // Prefere janela no fim da tarde / início da manhã se houver, senão a maior janela que cabe
  const preferred =
    fitting.find((w) => w.start >= 17 * 60 && w.start <= 20 * 60) ??
    fitting.find((w) => w.start >= 6 * 60 && w.start <= 10 * 60) ??
    fitting[0];

  if (preferred) {
    return {
      plannedMinute: preferred.start,
      routineHint: `Janela livre na rotina (${formatClock(preferred.start)}–${formatClock(preferred.end)} · ${preferred.minutes} min)`,
    };
  }

  return {
    plannedMinute: 18 * 60,
    routineHint: 'Dia apertado na rotina — ajuste o horário ou considere sessão mais curta.',
  };
}

const RECOVERY_EXEMPT: ReadonlySet<MuscleGroup> = new Set(['cardio', 'core']);

function primaryLoadMuscles(muscles: readonly MuscleGroup[]): MuscleGroup[] {
  return muscles.filter((m) => !RECOVERY_EXEMPT.has(m));
}

function hasRecoveryConflictOnDate(
  session: Pick<MicrocycleSessionData, 'id' | 'muscleGroups' | 'intensity' | 'kind'>,
  candidateDate: string,
  otherSessions: readonly MicrocycleSessionData[],
): string | null {
  if (session.kind === 'recovery' || session.kind === 'mobility') return null;

  const targetMuscles = primaryLoadMuscles(session.muscleGroups);
  for (const other of otherSessions) {
    if (other.id === session.id || other.status === 'skipped') continue;
    const gap = Math.abs(diffDaysKeys(candidateDate, other.date));
    if (gap === 0 && session.intensity === 'heavy' && other.intensity === 'heavy') {
      return `Já há outra sessão pesada ("${other.title}") no mesmo dia.`;
    }
    if (gap <= 1 && targetMuscles.length > 0) {
      const overlap = primaryLoadMuscles(other.muscleGroups).filter((m) => targetMuscles.includes(m));
      if (overlap.length > 0) {
        return `Menos de 48h de recuperação para ${overlap.join(', ')} em relação a "${other.title}" (${other.date.slice(8, 10)}/${other.date.slice(5, 7)}).`;
      }
    }
  }
  return null;
}

/**
 * Avalia se remarcar uma sessão para `targetDate` respeita o descanso muscular de 48h (Item 22).
 * Se houver conflito, avisa com clareza e sugere um dia alternativo na semana — sem bloquear nem culpar.
 */
export function evaluateRescheduleRecovery(
  session: Pick<MicrocycleSessionData, 'id' | 'muscleGroups' | 'intensity' | 'kind'>,
  targetDate: string,
  weekStart: string,
  otherSessions: readonly MicrocycleSessionData[],
): { ok: boolean; warning: string | null; suggestedAlternativeDate: string | null } {
  const warning = hasRecoveryConflictOnDate(session, targetDate, otherSessions);
  if (!warning) {
    return { ok: true, warning: null, suggestedAlternativeDate: null };
  }

  // Procura um dia na mesma semana sem conflito de recuperação
  const monday = trainingMondayOf(weekStart);
  let suggested: string | null = null;
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDays(monday, offset);
    if (candidate === targetDate) continue;
    if (!hasRecoveryConflictOnDate(session, candidate, otherSessions)) {
      suggested = candidate;
      break;
    }
  }

  return { ok: false, warning, suggestedAlternativeDate: suggested };
}
