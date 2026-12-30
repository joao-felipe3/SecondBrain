export type MesocycleFocus =
  'strength' | 'hypertrophy' | 'aerobic_base' | 'endurance' | 'power' | 'mobility' | 'deload' | 'custom';

export type TrainingWeekIntensity = 'light' | 'medium' | 'heavy';

export type MuscleGroup =
  | 'chest'
  | 'back'
  | 'quads'
  | 'hamstrings'
  | 'glutes'
  | 'shoulders'
  | 'biceps'
  | 'triceps'
  | 'core'
  | 'calves'
  | 'full_body'
  | 'cardio';

export type TrainingSessionKind =
  'strength' | 'hypertrophy' | 'cardio' | 'mobility' | 'mixed' | 'recovery';

export type TrainingSessionStatus = 'planned' | 'done' | 'rescheduled' | 'skipped';

export interface ExerciseItem {
  id: string;
  name: string;
  muscleGroup: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: string[];
  notes: string;
  substitutes: string[];
  isCardio: boolean;
  archived: boolean;
}

export interface MesocycleWeekPlan {
  weekNumber: number;
  weekStart: string;
  intensity: TrainingWeekIntensity;
  volumePercent: number;
  targetSessions: number;
  targetRpe: number;
  isDeload: boolean;
  notes: string;
}

export interface MesocycleItem {
  id: string;
  order: number;
  title: string;
  focus: MesocycleFocus;
  startDate: string;
  weeksCount: number;
  notes: string;
  weeks: MesocycleWeekPlan[];
}

export interface MacrocycleItem {
  id: string;
  title: string;
  goal: string;
  startDate: string;
  targetDate: string;
  active: boolean;
  notes: string;
  mesocycles: MesocycleItem[];
}

export interface PlannedExercise {
  exerciseId: string | null;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string;
  targetRpe: number | null;
  restSeconds: number;
  notes: string;
}

export interface MicrocycleSession {
  id: string;
  date: string;
  dayOfWeek: number;
  title: string;
  kind: TrainingSessionKind;
  plannedMinute: number;
  durationMinutes: number;
  intensity: TrainingWeekIntensity;
  muscleGroups: MuscleGroup[];
  plannedExercises: PlannedExercise[];
  status: TrainingSessionStatus;
  routineHint: string | null;
  routineCommitmentId: string | null;
  recoveryWarning: string | null;
  notes: string;
}

export interface ActiveCycleContext {
  macrocycleId: string;
  macrocycleTitle: string;
  mesocycleId: string;
  mesocycleTitle: string;
  focus: MesocycleFocus;
  week: MesocycleWeekPlan;
}

export interface MicrocycleWeek {
  id: string | null;
  weekStart: string;
  weekEnd: string;
  macrocycleId: string | null;
  mesocycleId: string | null;
  mesocycleTitle: string | null;
  weekIntensity: TrainingWeekIntensity;
  isDeload: boolean;
  notes: string;
  cycleContext: ActiveCycleContext | null;
  sessions: MicrocycleSession[];
}

export interface RescheduleResponse {
  microcycle: MicrocycleWeek;
  recoveryCheck: {
    ok: boolean;
    warning: string | null;
    suggestedAlternativeDate: string | null;
  };
}

export const FOCUS_LABELS: Record<MesocycleFocus, string> = {
  strength: '🏋️ Força',
  hypertrophy: '💪 Hipertrofia',
  aerobic_base: '🫀 Base aeróbica',
  endurance: '🏃 Resistência',
  power: '⚡ Potência',
  mobility: '🧘 Mobilidade',
  deload: '🌿 Semana leve (Deload)',
  custom: '🎯 Foco próprio',
};

export const INTENSITY_LABELS: Record<TrainingWeekIntensity, string> = {
  light: '🌿 Leve (Deload)',
  medium: '⚖️ Média',
  heavy: '🔥 Pesada',
};

export const MUSCLE_LABELS: Record<MuscleGroup, string> = {
  chest: 'Peito',
  back: 'Costas',
  quads: 'Quadríceps',
  hamstrings: 'Posterior',
  glutes: 'Glúteos',
  shoulders: 'Ombros',
  biceps: 'Bíceps',
  triceps: 'Tríceps',
  core: 'Core',
  calves: 'Panturrilhas',
  full_body: 'Corpo inteiro',
  cardio: 'Cardio',
};

export const SESSION_KIND_LABELS: Record<TrainingSessionKind, string> = {
  strength: 'Força',
  hypertrophy: 'Hipertrofia',
  cardio: 'Cardio',
  mobility: 'Mobilidade',
  mixed: 'Misto',
  recovery: 'Recuperação ativa',
};

export const SESSION_STATUS_LABELS: Record<TrainingSessionStatus, string> = {
  planned: 'Planejada',
  done: 'Concluída',
  rescheduled: 'Remarcada',
  skipped: 'Descanso / Pulei',
};
