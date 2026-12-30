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
