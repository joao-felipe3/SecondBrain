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

// --------------------------------------------------------------------------- Fatia 4 (Itens 24–28)

export type CardioZone = 'z1' | 'z2' | 'z3' | 'z4' | 'z5';
export type CardioSource = 'manual' | 'fit3_health_connect';
export type ProgressionAction = 'increase_load' | 'increase_reps' | 'hold' | 'deload' | 'hold_or_reduce';
export type ProgressionDecision = 'pending' | 'accepted' | 'dismissed';

export type PainBodyArea =
  'shoulder' | 'knee' | 'lower_back' | 'wrist' | 'hip' | 'ankle' | 'neck' | 'elbow' | 'other';
export type PainSeverity = 'mild' | 'moderate' | 'sharp';
export type PainSensation = 'tightness' | 'ache' | 'sharp_pain' | 'joint_discomfort' | 'fatigue';
export type PainActionTaken =
  'continued_modified' | 'swapped_exercise' | 'stopped_exercise' | 'stopped_session';

export interface WorkoutSetLog {
  setNumber: number;
  reps: number;
  weightKg: number;
  rpe: number | null;
  rir: number | null;
  restSeconds: number;
  completed: boolean;
  isWarmup: boolean;
  notes: string;
}

export interface WorkoutExerciseLog {
  exerciseId: string | null;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  substitutedFrom: string | null;
  progressionDecision: ProgressionDecision;
  sets: WorkoutSetLog[];
  notes: string;
}

export interface CardioEntry {
  modality: string;
  durationMinutes: number;
  distanceKm: number | null;
  zone: CardioZone | null;
  avgHeartRateBpm: number | null;
  maxHeartRateBpm: number | null;
  steps: number | null;
  source: CardioSource;
  notes: string;
}

export interface WorkoutLogItem {
  id: string;
  clientId: string | null;
  date: string;
  weekStart: string;
  title: string;
  kind: TrainingSessionKind;
  microcycleWeekStart: string | null;
  microcycleSessionId: string | null;
  durationMinutes: number;
  startedAt: string | null;
  finishedAt: string | null;
  sessionRpe: number | null;
  exercises: WorkoutExerciseLog[];
  cardio: CardioEntry | null;
  notes: string;
}

export interface ExerciseLastMark {
  exerciseKey: string;
  exerciseName: string;
  date: string;
  workingSets: number;
  topWeightKg: number;
  minReps: number;
  maxReps: number;
  avgRpe: number | null;
  avgRir: number | null;
  summary: string;
}

export interface ProgressionSuggestion {
  exerciseKey: string;
  exerciseName: string;
  action: ProgressionAction;
  suggestedWeightKg: number | null;
  suggestedReps: string | null;
  deltaKg: number;
  ruleLabel: string;
  explanation: string;
  lastMark: ExerciseLastMark | null;
}

export interface MuscleVolumeStat {
  muscleGroup: MuscleGroup;
  sets: number;
  reps: number;
  volumeKg: number;
  previousWeekSets: number;
  deltaSets: number;
}

export interface ExerciseEvolutionPoint {
  date: string;
  workoutId: string;
  topWeightKg: number;
  bestReps: number;
  estimated1RmKg: number;
  workingSets: number;
  volumeKg: number;
  avgRpe: number | null;
}

export interface ExerciseRecordStat {
  exerciseKey: string;
  exerciseName: string;
  muscleGroup: MuscleGroup;
  sessionsCount: number;
  maxWeightKg: number;
  maxWeightDate: string;
  bestSetVolumeKg: number;
  bestReps: number;
  estimated1RmKg: number;
  lastDate: string;
  history: ExerciseEvolutionPoint[];
}

export interface CardioAnalyticsSummary {
  weekSessions: number;
  weekMinutes: number;
  weekDistanceKm: number;
  fit3SyncedCount: number;
  zones: Partial<Record<CardioZone, number>>;
  recent: Array<{
    workoutId: string;
    date: string;
    title: string;
    cardio: CardioEntry;
  }>;
}

export interface TrainingAnalytics {
  weekStart: string;
  weekEnd: string;
  sessionsThisWeek: number;
  totalWorkingSetsThisWeek: number;
  totalVolumeKgThisWeek: number;
  weeklyMuscleVolume: MuscleVolumeStat[];
  exerciseRecords: ExerciseRecordStat[];
  cardioSummary: CardioAnalyticsSummary;
}

export interface PainLogItem {
  id: string;
  date: string;
  bodyArea: PainBodyArea;
  exerciseId: string | null;
  exerciseName: string | null;
  workoutLogId: string | null;
  severity: PainSeverity;
  sensation: PainSensation;
  actionTaken: PainActionTaken;
  notes: string;
}

export interface PainSafetyGuidance {
  level: 'caution' | 'stop_or_swap' | 'seek_professional';
  headline: string;
  recommendation: string;
  disclaimer: string;
  suggestedSubstitutes: string[];
  recentOccurrencesIn14d: number;
  recommendProfessional: boolean;
}

export interface ActiveWorkoutDraft {
  clientId: string;
  title: string;
  date: string;
  kind: TrainingSessionKind;
  microcycleWeekStart: string | null;
  microcycleSessionId: string | null;
  startedAt: string;
  sessionRpe: number | null;
  exercises: WorkoutExerciseLog[];
  cardio: CardioEntry | null;
  notes: string;
}

export const CARDIO_ZONE_LABELS: Record<CardioZone, string> = {
  z1: 'Z1 · Muito leve (50–60%)',
  z2: 'Z2 · Base aeróbica (60–70%)',
  z3: 'Z3 · Moderado (70–80%)',
  z4: 'Z4 · Limiar (80–90%)',
  z5: 'Z5 · Máximo (90–100%)',
};

export const PAIN_AREA_LABELS: Record<PainBodyArea, string> = {
  shoulder: 'Ombro',
  knee: 'Joelho',
  lower_back: 'Lombar',
  wrist: 'Punho',
  hip: 'Quadril',
  ankle: 'Tornozelo',
  neck: 'Pescoço',
  elbow: 'Cotovelo',
  other: 'Outra região',
};

export const PAIN_SEVERITY_LABELS: Record<PainSeverity, string> = {
  mild: 'Leve (aviso)',
  moderate: 'Moderada (atrapalha)',
  sharp: 'Aguda / forte (parar)',
};

export const PAIN_SENSATION_LABELS: Record<PainSensation, string> = {
  tightness: 'Tensão / rigidez',
  ache: 'Dor surda / incômodo',
  sharp_pain: 'Pontada / fisgada',
  joint_discomfort: 'Desconforto articular',
  fatigue: 'Fadiga local excessiva',
};

export const PAIN_ACTION_LABELS: Record<PainActionTaken, string> = {
  continued_modified: 'Continuei adaptando carga/amplitude',
  swapped_exercise: 'Troquei por substituto',
  stopped_exercise: 'Parei este exercício',
  stopped_session: 'Encerrei a sessão para me cuidar',
};
