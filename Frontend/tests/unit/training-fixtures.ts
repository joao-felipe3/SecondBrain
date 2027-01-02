// Dados de treino para os testes das telas do celular.
import { shiftDateKey, todayDateKeyLocal, todayMondayKey } from '~/features/home/kitchen.types';
import type {
  ExerciseItem,
  MicrocycleSession,
  MicrocycleWeek,
  PlannedExercise,
  ProgressionSuggestion,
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
