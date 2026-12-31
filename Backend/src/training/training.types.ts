export const MESOCYCLE_FOCUSES = [
  'strength',
  'hypertrophy',
  'aerobic_base',
  'endurance',
  'power',
  'mobility',
  'deload',
  'custom',
] as const;
export type MesocycleFocus = (typeof MESOCYCLE_FOCUSES)[number];

export const TRAINING_WEEK_INTENSITIES = ['light', 'medium', 'heavy'] as const;
export type TrainingWeekIntensity = (typeof TRAINING_WEEK_INTENSITIES)[number];

export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'quads',
  'hamstrings',
  'glutes',
  'shoulders',
  'biceps',
  'triceps',
  'core',
  'calves',
  'full_body',
  'cardio',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

export const TRAINING_SESSION_KINDS = [
  'strength',
  'hypertrophy',
  'cardio',
  'mobility',
  'mixed',
  'recovery',
] as const;
export type TrainingSessionKind = (typeof TRAINING_SESSION_KINDS)[number];

export const TRAINING_SESSION_STATUSES = ['planned', 'done', 'rescheduled', 'skipped'] as const;
export type TrainingSessionStatus = (typeof TRAINING_SESSION_STATUSES)[number];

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

export interface MesocycleData {
  id: string;
  order: number;
  title: string;
  focus: MesocycleFocus;
  startDate: string;
  weeksCount: number;
  notes: string;
  weeks: MesocycleWeekPlan[];
}

export interface PlannedExerciseItem {
  exerciseId: string | null;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string;
  targetRpe: number | null;
  restSeconds: number;
  notes: string;
}

export interface MicrocycleSessionData {
  id: string;
  date: string;
  dayOfWeek: number;
  title: string;
  kind: TrainingSessionKind;
  plannedMinute: number;
  durationMinutes: number;
  intensity: TrainingWeekIntensity;
  muscleGroups: MuscleGroup[];
  plannedExercises: PlannedExerciseItem[];
  status: TrainingSessionStatus;
  routineHint: string | null;
  routineCommitmentId: string | null;
  recoveryWarning: string | null;
  notes: string;
}

export interface SeedExerciseDefinition {
  name: string;
  muscleGroup: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: string[];
  notes: string;
  substitutes: string[];
  isCardio: boolean;
}

export const DEFAULT_EXERCISE_SEEDS: readonly SeedExerciseDefinition[] = [
  {
    name: 'Agachamento livre',
    muscleGroup: 'quads',
    secondaryMuscles: ['glutes', 'core'],
    equipment: ['barra', 'rack'],
    notes: 'Manter tronco firme e profundidade confortável sem dor lombar.',
    substitutes: ['Agachamento goblet', 'Leg press 45°', 'Afundo com halteres'],
    isCardio: false,
  },
  {
    name: 'Supino reto com barra',
    muscleGroup: 'chest',
    secondaryMuscles: ['triceps', 'shoulders'],
    equipment: ['barra', 'banco'],
    notes: 'Escápulas retraídas e controle na descida.',
    substitutes: ['Supino reto com halteres', 'Flexão de braços', 'Supino máquina'],
    isCardio: false,
  },
  {
    name: 'Puxada frente na polia',
    muscleGroup: 'back',
    secondaryMuscles: ['biceps'],
    equipment: ['polia'],
    notes: 'Puxar cotovelos para baixo evitando balançar o tronco.',
    substitutes: ['Barra fixa', 'Remada curvada com halteres', 'Remada baixa'],
    isCardio: false,
  },
  {
    name: 'Levantamento terra romeno (RDL)',
    muscleGroup: 'hamstrings',
    secondaryMuscles: ['glutes', 'back'],
    equipment: ['barra', 'halteres'],
    notes: 'Dobradiça de quadril mantendo a barra próxima às pernas.',
    substitutes: ['Mesa flexora', 'Cadeira flexora', 'Elevação pélvica'],
    isCardio: false,
  },
  {
    name: 'Desenvolvimento com halteres',
    muscleGroup: 'shoulders',
    secondaryMuscles: ['triceps', 'core'],
    equipment: ['halteres', 'banco'],
    notes: 'Cotovelos levemente à frente do plano dos ombros.',
    substitutes: ['Desenvolvimento máquina', 'Elevação lateral', 'Pike push-up'],
    isCardio: false,
  },
  {
    name: 'Remada serrote com halter',
    muscleGroup: 'back',
    secondaryMuscles: ['biceps', 'core'],
    equipment: ['halteres', 'banco'],
    notes: 'Puxar em direção ao quadril mantendo coluna neutra.',
    substitutes: ['Remada baixa na polia', 'Remada máquina', 'Remada invertida'],
    isCardio: false,
  },
  {
    name: 'Prancha abdominal',
    muscleGroup: 'core',
    secondaryMuscles: ['shoulders'],
    equipment: ['peso corporal'],
    notes: 'Glúteos contraídos e respiração contínua.',
    substitutes: ['Dead bug', 'Abdominal infra controlado', 'Pallof press'],
    isCardio: false,
  },
  {
    name: 'Corrida ou caminhada em Zona 2',
    muscleGroup: 'cardio',
    secondaryMuscles: ['quads', 'calves'],
    equipment: ['esteira', 'ar livre'],
    notes: 'Ritmo conversável (60% a 70% da FC máxima) para base aeróbica.',
    substitutes: ['Bicicleta ergométrica', 'Elíptico', 'Caminhada inclinada'],
    isCardio: true,
  },
];

// --------------------------------------------------------------------------- Fatia 4 (Itens 24–28)

export const CARDIO_ZONES = ['z1', 'z2', 'z3', 'z4', 'z5'] as const;
export type CardioZone = (typeof CARDIO_ZONES)[number];

export const CARDIO_SOURCES = ['manual', 'fit3_health_connect'] as const;
export type CardioSource = (typeof CARDIO_SOURCES)[number];

export const PROGRESSION_ACTIONS = [
  'increase_load',
  'increase_reps',
  'hold',
  'deload',
  'hold_or_reduce',
] as const;
export type ProgressionAction = (typeof PROGRESSION_ACTIONS)[number];

export const PROGRESSION_DECISIONS = ['pending', 'accepted', 'dismissed'] as const;
export type ProgressionDecision = (typeof PROGRESSION_DECISIONS)[number];

export const PAIN_BODY_AREAS = [
  'shoulder',
  'knee',
  'lower_back',
  'wrist',
  'hip',
  'ankle',
  'neck',
  'elbow',
  'other',
] as const;
export type PainBodyArea = (typeof PAIN_BODY_AREAS)[number];

export const PAIN_SEVERITIES = ['mild', 'moderate', 'sharp'] as const;
export type PainSeverity = (typeof PAIN_SEVERITIES)[number];

export const PAIN_SENSATIONS = [
  'tightness',
  'ache',
  'sharp_pain',
  'joint_discomfort',
  'fatigue',
] as const;
export type PainSensation = (typeof PAIN_SENSATIONS)[number];

export const PAIN_ACTIONS_TAKEN = [
  'continued_modified',
  'swapped_exercise',
  'stopped_exercise',
  'stopped_session',
] as const;
export type PainActionTaken = (typeof PAIN_ACTIONS_TAKEN)[number];

export interface WorkoutSetLogData {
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

export interface WorkoutExerciseLogData {
  exerciseId: string | null;
  name: string;
  muscleGroup: MuscleGroup;
  targetSets: number;
  targetReps: string;
  restSeconds: number;
  substitutedFrom: string | null;
  progressionDecision: ProgressionDecision;
  sets: WorkoutSetLogData[];
  notes: string;
}

export interface CardioEntryData {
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

export interface PainSafetyGuidance {
  level: 'caution' | 'stop_or_swap' | 'seek_professional';
  headline: string;
  recommendation: string;
  disclaimer: string;
  suggestedSubstitutes: string[];
  recentOccurrencesIn14d: number;
  recommendProfessional: boolean;
}
