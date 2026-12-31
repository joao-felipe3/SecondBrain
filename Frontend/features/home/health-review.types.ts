import type { TrainingSessionKind, TrainingWeekIntensity } from '../training/training.types';

export type WeeklyHealthBlocker =
  'planning' | 'shopping' | 'cooking' | 'outside_home' | 'training_fit' | 'recovery';

export const WEEKLY_BLOCKER_LABELS: Record<WeeklyHealthBlocker, string> = {
  planning: 'Planejar a semana',
  shopping: 'Comprar ingredientes',
  cooking: 'Cozinhar / preparar marmitas',
  outside_home: 'Manter fora de casa',
  training_fit: 'Encaixar treinos na rotina',
  recovery: 'Descanso e recuperação',
};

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
  reservedMinutes: number;
  unreservedMinutes: number;
  energyCost: number;
  workCapacityFactor: number;
  avoidDeepFocusWindow: AvoidDeepFocusWindow | null;
  guidance: string;
  sessions: TrainingDaySessionSummary[];
}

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

export interface CycleMealSync {
  weekStart: string;
  nextWeekStart: string;
  prepRecommendation: CyclePrepRecommendation;
  periWorkoutHints: PeriWorkoutMealHint[];
  summary: string;
}

export interface WeeklyHealthReview {
  id: string;
  weekStart: string;
  blockers: WeeklyHealthBlocker[];
  whatWorked: string;
  oneAdjustment: string;
  completedAt: string;
}

export type BodyMeasurementField = 'weightKg' | 'waistCm' | 'chestCm' | 'hipCm' | 'armCm' | 'thighCm';

export type TrendDirection = 'stable' | 'up' | 'down' | 'insufficient_data';

export interface BodyMeasurementEntry {
  id: string;
  date: string;
  weightKg: number | null;
  waistCm: number | null;
  chestCm: number | null;
  hipCm: number | null;
  armCm: number | null;
  thighCm: number | null;
  notes: string;
}

export interface BodyMeasurementTrend {
  field: BodyMeasurementField;
  label: string;
  unit: string;
  sampleCount: number;
  latestValue: number | null;
  latestDate: string | null;
  movingAverage: number | null;
  deltaFromPreviousWindow: number | null;
  direction: TrendDirection;
  summary: string;
}

export interface BodyMeasurementsOverview {
  numberlessMode: boolean;
  remindersEnabled: boolean;
  entries: BodyMeasurementEntry[];
  trends: BodyMeasurementTrend[];
}

export const TREND_DIRECTION_LABELS: Record<TrendDirection, string> = {
  stable: 'Estável',
  up: 'Subida suave',
  down: 'Queda suave',
  insufficient_data: 'Coletando base',
};
