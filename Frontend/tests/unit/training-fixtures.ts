// Dados de treino para os testes das telas do celular.
import { shiftDateKey, todayDateKeyLocal, todayMondayKey } from '~/features/home/kitchen.types';
import type {
  ExerciseItem,
  ExerciseRecordStat,
  MacrocycleItem,
  MesocycleItem,
  MicrocycleSession,
  MicrocycleWeek,
  PlannedExercise,
  ProgressionSuggestion,
  TrainingAnalytics,
} from '~/features/training/training.types';

export const MONDAY = todayMondayKey();
export const TODAY = todayDateKeyLocal();
export const OTHER = shiftDateKey(MONDAY, TODAY === MONDAY ? 1 : 0);

export const planned = (name: string, over: Partial<PlannedExercise> = {}): PlannedExercise => ({
  exerciseId: null,
  name,
  muscleGroup: 'quads',
  targetSets: 2,
  targetReps: '8',
  targetRpe: null,
  restSeconds: 90,
  notes: '',
  ...over,
});
export const session = (over: Partial<MicrocycleSession> = {}): MicrocycleSession => ({
  id: 's1',
  date: TODAY,
  dayOfWeek: 1,
  title: 'Força: pernas',
  kind: 'strength',
  plannedMinute: 1110,
  durationMinutes: 60,
  intensity: 'heavy',
  muscleGroups: [],
  plannedExercises: [
    planned('Agachamento livre'),
    planned('Prancha', { muscleGroup: 'core', targetSets: 1, targetReps: '40 s' }),
  ],
  status: 'planned',
  routineHint: null,
  routineCommitmentId: null,
  recoveryWarning: null,
  notes: '',
  ...over,
});
export const week = (sessions: MicrocycleSession[]): MicrocycleWeek => ({
  id: 'w',
  weekStart: MONDAY,
  weekEnd: shiftDateKey(MONDAY, 6),
  macrocycleId: null,
  mesocycleId: null,
  mesocycleTitle: null,
  weekIntensity: 'medium',
  isDeload: false,
  notes: '',
  cycleContext: null,
  sessions,
});
export const item = (id: string, name: string, over: Partial<ExerciseItem> = {}): ExerciseItem => ({
  id,
  name,
  muscleGroup: 'quads',
  secondaryMuscles: [],
  equipment: [],
  notes: '',
  substitutes: [],
  isCardio: false,
  archived: false,
  ...over,
});
export const CATALOG = [
  item('e1', 'Agachamento livre', { substitutes: ['Leg press'] }),
  item('e2', 'Cadeira extensora'),
  item('e3', 'Supino reto', { muscleGroup: 'chest' }),
];
export const suggestion = (over: Partial<ProgressionSuggestion> = {}): ProgressionSuggestion => ({
  exerciseKey: 'k',
  exerciseName: 'Agachamento livre',
  action: 'increase_load',
  suggestedWeightKg: 62.5,
  suggestedReps: '8',
  deltaKg: 2.5,
  ruleLabel: 'Dupla progressão',
  explanation: 'Você completou 8 reps em todas as séries.',
  lastMark: {
    exerciseKey: 'k',
    exerciseName: 'Agachamento livre',
    date: shiftDateKey(TODAY, -7),
    workingSets: 2,
    topWeightKg: 60,
    minReps: 8,
    maxReps: 8,
    avgRpe: null,
    avgRir: 3,
    summary: '2×8 @ 60 kg',
  },
  ...over,
});

/** quatro semanas a partir de 14/12/2026: média, média, pesada e leve */
export const block = (over: Partial<MesocycleItem> = {}): MesocycleItem => ({
  id: 'b1',
  order: 1,
  title: 'Base',
  focus: 'strength',
  startDate: '2026-12-14',
  weeksCount: 4,
  notes: '',
  weeks: (['medium', 'medium', 'heavy', 'light'] as const).map((intensity, i) => ({
    weekNumber: i + 1,
    weekStart: shiftDateKey('2026-12-14', i * 7),
    intensity,
    volumePercent: [90, 100, 115, 60][i]!,
    targetSessions: 4,
    targetRpe: 7.5,
    isDeload: intensity === 'light',
    notes: '',
  })),
  ...over,
});
/** doze semanas, de 14/12/2026 a 08/03/2027 */
export const cycle = (over: Partial<MacrocycleItem> = {}): MacrocycleItem => ({
  id: 'c1',
  title: 'Força do verão',
  goal: 'Ganhar força',
  startDate: '2026-12-14',
  targetDate: '2027-03-08',
  active: true,
  notes: '',
  mesocycles: [block()],
  ...over,
});
export const record = (over: Partial<ExerciseRecordStat> = {}): ExerciseRecordStat => ({
  exerciseKey: 'id:e1',
  exerciseName: 'Agachamento livre',
  muscleGroup: 'quads',
  sessionsCount: 2,
  maxWeightKg: 82.5,
  maxWeightDate: '2027-01-01',
  bestSetVolumeKg: 495,
  bestReps: 12,
  estimated1RmKg: 99,
  lastDate: '2027-01-01',
  history: [
    { date: '2026-12-25', topWeightKg: 80 },
    { date: '2027-01-01', topWeightKg: 82.5 },
  ].map((point) => ({
    ...point,
    workoutId: point.date,
    bestReps: 6,
    estimated1RmKg: 99,
    workingSets: 4,
    volumeKg: 1900,
    avgRpe: null,
  })),
  ...over,
});
export const analytics = (over: Partial<TrainingAnalytics> = {}): TrainingAnalytics => ({
  weekStart: MONDAY,
  weekEnd: shiftDateKey(MONDAY, 6),
  sessionsThisWeek: 3,
  totalWorkingSetsThisWeek: 25,
  totalVolumeKgThisWeek: 5640,
  weeklyMuscleVolume: [
    { muscleGroup: 'quads', sets: 4, reps: 24, volumeKg: 1900, previousWeekSets: 4, deltaSets: 0 },
    { muscleGroup: 'back', sets: 7, reps: 56, volumeKg: 2500, previousWeekSets: 4, deltaSets: 3 },
  ],
  exerciseRecords: [record()],
  cardioSummary: {
    weekSessions: 1,
    weekMinutes: 45,
    weekDistanceKm: 4.2,
    fit3SyncedCount: 0,
    zones: { z2: 45 },
    recent: [
      {
        workoutId: 'w1',
        date: TODAY,
        title: 'Caminhada',
        cardio: {
          modality: 'Caminhada',
          durationMinutes: 45,
          distanceKm: 4.2,
          zone: 'z2',
          avgHeartRateBpm: 112,
          maxHeartRateBpm: null,
          steps: null,
          source: 'manual',
          notes: '',
        },
      },
    ],
  },
  ...over,
});
