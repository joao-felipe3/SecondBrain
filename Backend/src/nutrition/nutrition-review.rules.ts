import { formatMinuteHm } from '../training/training-integration.rules';
import type { MicrocycleSessionData, TrainingWeekIntensity } from '../training/training.types';
import type { MealPlanSlotData } from './nutrition.types';

export interface CyclePrepRecommendation {
  level: 'boost' | 'deload' | 'normal';
  extraPortions: number;
  currentWeekIntensity: TrainingWeekIntensity;
  nextWeekIntensity: TrainingWeekIntensity;
  nextWeekIsDeload: boolean;
  message: string;
}

export interface PeriWorkoutMealHint {
  sessionId: string;
  date: string;
  sessionTitle: string;
  sessionMinute: number;
  sessionDurationMinutes: number;
  sessionIntensity: TrainingWeekIntensity;
  hasPreWorkoutMeal: boolean;
  hasPostWorkoutMeal: boolean;
  preSlotLabel: string | null;
  postSlotLabel: string | null;
  suggestedAction: string;
  suggestedSlotId: string | null;
  suggestedMinute: number;
}

export interface CycleMealSyncResult {
  weekStart: string;
  nextWeekStart: string;
  prepRecommendation: CyclePrepRecommendation;
  periWorkoutHints: PeriWorkoutMealHint[];
  summary: string;
}

export interface CycleMealSyncInput {
  weekStart: string;
  nextWeekStart: string;
  currentWeekIntensity: TrainingWeekIntensity;
  currentWeekIsDeload: boolean;
  nextWeekIntensity: TrainingWeekIntensity;
  nextWeekIsDeload: boolean;
  trainingSessions: readonly MicrocycleSessionData[];
  mealSlots: readonly MealPlanSlotData[];
}

function slotHasMeal(slot: MealPlanSlotData): boolean {
  return Boolean(slot.mealTitle.trim() || slot.recipeId || slot.planBTitle.trim() || slot.planBRecipeId);
}

/**
 * Conecta o cardápio semanal ao ciclo de treino (Fase 19, item 30):
 * - recomenda preparo extra antes de semanas pesadas;
 * - verifica refeição prevista perto de cada sessão (pré-treino e pós-treino).
 */
export function buildCycleMealSync(input: CycleMealSyncInput): CycleMealSyncResult {
  let prepRecommendation: CyclePrepRecommendation;

  if (input.nextWeekIntensity === 'heavy' && !input.nextWeekIsDeload) {
    prepRecommendation = {
      level: 'boost',
      extraPortions: 3,
      currentWeekIntensity: input.currentWeekIntensity,
      nextWeekIntensity: input.nextWeekIntensity,
      nextWeekIsDeload: false,
      message:
        'A próxima semana de treino é pesada: vale adiantar 2 a 3 porções extras no Dia de Cozinhar para poupar energia nos dias mais exigentes.',
    };
  } else if (input.currentWeekIntensity === 'heavy' && !input.currentWeekIsDeload) {
    prepRecommendation = {
      level: 'boost',
      extraPortions: 2,
      currentWeekIntensity: input.currentWeekIntensity,
      nextWeekIntensity: input.nextWeekIntensity,
      nextWeekIsDeload: input.nextWeekIsDeload,
      message:
        'Semana atual pesada no treino: priorize refeições prontas ou Plano B rápido nos dias de sessão intensa.',
    };
  } else if (input.currentWeekIsDeload || input.nextWeekIsDeload) {
    prepRecommendation = {
      level: 'deload',
      extraPortions: 0,
      currentWeekIntensity: input.currentWeekIntensity,
      nextWeekIntensity: input.nextWeekIntensity,
      nextWeekIsDeload: input.nextWeekIsDeload,
      message:
        'Semana leve (deload) no horizonte: mantenha o preparo habitual sem necessidade de volume extra.',
    };
  } else {
    prepRecommendation = {
      level: 'normal',
      extraPortions: 0,
      currentWeekIntensity: input.currentWeekIntensity,
      nextWeekIntensity: input.nextWeekIntensity,
      nextWeekIsDeload: false,
      message: 'Ciclo em ritmo regular: preparo padrão da semana atende bem aos seus treinos.',
    };
  }

  const activeWorkouts = input.trainingSessions.filter(
    (s) => s.status !== 'skipped' && s.kind !== 'recovery' && s.kind !== 'mobility',
  );

  const periWorkoutHints: PeriWorkoutMealHint[] = activeWorkouts.map((session) => {
    const daySlots = input.mealSlots.filter((slot) => slot.date === session.date);
    const sessionStart = session.plannedMinute;
    const sessionEnd = sessionStart + session.durationMinutes;

    const preSlot = daySlots.find(
      (slot) =>
        slot.plannedMinute >= sessionStart - 150 &&
        slot.plannedMinute <= sessionStart - 30 &&
        slotHasMeal(slot),
    );
    const postSlot = daySlots.find(
      (slot) =>
        slot.plannedMinute >= sessionEnd - 15 &&
        slot.plannedMinute <= sessionEnd + 120 &&
        slotHasMeal(slot),
    );

    const emptyNearSlot = daySlots.find(
      (slot) =>
        !slotHasMeal(slot) &&
        ((slot.plannedMinute >= sessionStart - 150 && slot.plannedMinute <= sessionStart - 30) ||
          (slot.plannedMinute >= sessionEnd - 15 && slot.plannedMinute <= sessionEnd + 120)),
    );

    let suggestedAction = 'Refeições pré e pós-treino já previstas perto da sessão.';
    let suggestedMinute = Math.max(6 * 60, sessionStart - 90);

    if (!preSlot && !postSlot) {
      suggestedMinute = Math.max(6 * 60, sessionStart - 90);
      suggestedAction = `Treino às ${formatMinuteHm(sessionStart)}: preveja um lanche leve por volta de ${formatMinuteHm(suggestedMinute)} ou uma refeição até ${formatMinuteHm(Math.min(23 * 60, sessionEnd + 45))}.`;
    } else if (!preSlot) {
      suggestedMinute = Math.max(6 * 60, sessionStart - 90);
      suggestedAction = `Pós-treino coberto (${postSlot?.label}); vale prever um lanche leve antes do treino por volta de ${formatMinuteHm(suggestedMinute)}.`;
    } else if (!postSlot) {
      suggestedMinute = Math.min(23 * 60, sessionEnd + 30);
      suggestedAction = `Pré-treino coberto (${preSlot.label}); vale prever uma refeição de recuperação por volta de ${formatMinuteHm(suggestedMinute)}.`;
    }

    return {
      sessionId: session.id,
      date: session.date,
      sessionTitle: session.title,
      sessionMinute: sessionStart,
      sessionDurationMinutes: session.durationMinutes,
      sessionIntensity: session.intensity,
      hasPreWorkoutMeal: Boolean(preSlot),
      hasPostWorkoutMeal: Boolean(postSlot),
      preSlotLabel: preSlot ? `${preSlot.label} (${formatMinuteHm(preSlot.plannedMinute)})` : null,
      postSlotLabel: postSlot ? `${postSlot.label} (${formatMinuteHm(postSlot.plannedMinute)})` : null,
      suggestedAction,
      suggestedSlotId: emptyNearSlot?.id ?? null,
      suggestedMinute,
    };
  });

  const uncovered = periWorkoutHints.filter((h) => !h.hasPreWorkoutMeal || !h.hasPostWorkoutMeal).length;
  const summary =
    activeWorkouts.length === 0
      ? 'Nenhuma sessão de treino agendada nesta semana — o cardápio segue livre na sua rotina.'
      : uncovered === 0
        ? `Todas as ${activeWorkouts.length} sessões da semana têm refeição prevista por perto.`
        : `${uncovered} de ${activeWorkouts.length} sessões podem ganhar uma refeição prevista mais perto do horário do treino.`;

  return {
    weekStart: input.weekStart,
    nextWeekStart: input.nextWeekStart,
    prepRecommendation,
    periWorkoutHints,
    summary,
  };
}

// --------------------------------------------------------------------------- Tendências de medidas (Item 35)

export const BODY_MEASUREMENT_METRICS = [
  { field: 'weightKg', label: 'Peso', unit: 'kg', stableThreshold: 0.4 },
  { field: 'waistCm', label: 'Cintura', unit: 'cm', stableThreshold: 0.8 },
  { field: 'chestCm', label: 'Peitoral', unit: 'cm', stableThreshold: 0.8 },
  { field: 'hipCm', label: 'Quadril', unit: 'cm', stableThreshold: 0.8 },
  { field: 'armCm', label: 'Braço', unit: 'cm', stableThreshold: 0.5 },
  { field: 'thighCm', label: 'Coxa', unit: 'cm', stableThreshold: 0.8 },
] as const;

export type BodyMeasurementField = (typeof BODY_MEASUREMENT_METRICS)[number]['field'];
export type TrendDirection = 'stable' | 'up' | 'down' | 'insufficient_data';

export interface BodyMeasurementPoint {
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  armCm: number | null;
  thighCm: number | null;
}

export interface BodyMeasurementTrend {
  field: BodyMeasurementField;
  label: string;
  unit: string;
  sampleCount: number;
  latestValue: number | null;
  latestDate: string | null;
  /** Média móvel das últimas até 4 medições (mostrada como tendência, nunca foto isolada). */
  movingAverage: number | null;
  /** Diferença neutra entre a janela recente e a anterior (sem juízo de valor). */
  deltaFromPreviousWindow: number | null;
  direction: TrendDirection;
  summary: string;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

function avg(nums: readonly number[]): number {
  return nums.reduce((acc, v) => acc + v, 0) / nums.length;
}

/**
 * Calcula tendência calma por média móvel para medidas corporais opcionais (Fase 19, item 35).
 * Nunca classifica subir/descer como bom ou ruim.
 */
export function computeBodyMeasurementTrends(
  entriesDescOrAsc: readonly BodyMeasurementPoint[],
): BodyMeasurementTrend[] {
  const asc = [...entriesDescOrAsc].sort((a, b) => a.date.localeCompare(b.date));

  return BODY_MEASUREMENT_METRICS.map((meta) => {
    const valid = asc
      .map((e) => ({ date: e.date, value: e[meta.field] }))
      .filter(
        (p): p is { date: string; value: number } =>
          typeof p.value === 'number' && Number.isFinite(p.value),
      );

    if (valid.length === 0) {
      return {
        field: meta.field,
        label: meta.label,
        unit: meta.unit,
        sampleCount: 0,
        latestValue: null,
        latestDate: null,
        movingAverage: null,
        deltaFromPreviousWindow: null,
        direction: 'insufficient_data',
        summary: 'Sem registros ainda (opcional).',
      };
    }

    const latest = valid[valid.length - 1];
    const recentWindow = valid.slice(-4).map((p) => p.value);
    const movingAverage = round1(avg(recentWindow));

    if (valid.length < 3) {
      return {
        field: meta.field,
        label: meta.label,
        unit: meta.unit,
        sampleCount: valid.length,
        latestValue: round1(latest.value),
        latestDate: latest.date,
        movingAverage,
        deltaFromPreviousWindow: null,
        direction: 'insufficient_data',
        summary: `Média inicial de ${movingAverage} ${meta.unit} (adicione pelo menos 3 registros para ver tendência).`,
      };
    }

    const splitIdx = Math.max(1, valid.length - Math.min(4, Math.ceil(valid.length / 2)));
    const prevSlice = valid.slice(Math.max(0, splitIdx - 4), splitIdx).map((p) => p.value);
    const currSlice = valid.slice(splitIdx).map((p) => p.value);
    const delta = round1(avg(currSlice) - avg(prevSlice));

    let direction: TrendDirection = 'stable';
    let summary = `Tendência estável em torno de ${movingAverage} ${meta.unit}.`;
    if (delta >= meta.stableThreshold) {
      direction = 'up';
      summary = `Tendência de alta suave (+${delta} ${meta.unit} na média recente · ${movingAverage} ${meta.unit}).`;
    } else if (delta <= -meta.stableThreshold) {
      direction = 'down';
      summary = `Tendência de queda suave (${delta} ${meta.unit} na média recente · ${movingAverage} ${meta.unit}).`;
    }

    return {
      field: meta.field,
      label: meta.label,
      unit: meta.unit,
      sampleCount: valid.length,
      latestValue: round1(latest.value),
      latestDate: latest.date,
      movingAverage,
      deltaFromPreviousWindow: delta,
      direction,
      summary,
    };
  });
}
