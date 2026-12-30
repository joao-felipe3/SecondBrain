import {
  buildProgressionSuggestion,
  computeExerciseRecordsAndEvolution,
  computeWeeklyMuscleVolume,
  estimateEpley1Rm,
  evaluatePainSafety,
  extractExerciseLastMark,
  NON_DIAGNOSTIC_DISCLAIMER,
  parseTargetRepRange,
  type WorkoutRecordInput,
} from '../../../src/training/training-workout.rules';

const sampleWorkoutsDesc: WorkoutRecordInput[] = [
  {
    id: 'w2',
    date: '2026-12-28',
    weekStart: '2026-12-28',
    exercises: [
      {
        exerciseId: 'ex-supino',
        name: 'Supino reto com barra',
        muscleGroup: 'chest',
        targetSets: 3,
        targetReps: '8-12',
        restSeconds: 90,
        substitutedFrom: null,
        progressionDecision: 'pending',
        notes: '',
        sets: [
          {
            setNumber: 1,
            reps: 12,
            weightKg: 60,
            rpe: 7.5,
            rir: 2,
            restSeconds: 90,
            completed: true,
            isWarmup: false,
            notes: '',
          },
          {
            setNumber: 2,
            reps: 12,
            weightKg: 60,
            rpe: 8,
            rir: 2,
            restSeconds: 90,
            completed: true,
            isWarmup: false,
            notes: '',
          },
          {
            setNumber: 3,
            reps: 12,
            weightKg: 60,
            rpe: 8,
            rir: 2,
            restSeconds: 90,
            completed: true,
            isWarmup: false,
            notes: '',
          },
        ],
      },
      {
        exerciseId: 'ex-agacha',
        name: 'Agachamento livre',
        muscleGroup: 'quads',
        targetSets: 3,
        targetReps: '6-8',
        restSeconds: 120,
        substitutedFrom: null,
        progressionDecision: 'pending',
        notes: '',
        sets: [
          {
            setNumber: 1,
            reps: 8,
            weightKg: 100,
            rpe: 8,
            rir: 2,
            restSeconds: 120,
            completed: true,
            isWarmup: false,
            notes: '',
          },
          {
            setNumber: 2,
            reps: 8,
            weightKg: 100,
            rpe: 8,
            rir: 2,
            restSeconds: 120,
            completed: true,
            isWarmup: false,
            notes: '',
          },
          {
            setNumber: 3,
            reps: 8,
            weightKg: 100,
            rpe: 8.5,
            rir: 2,
            restSeconds: 120,
            completed: true,
            isWarmup: false,
            notes: '',
          },
        ],
      },
    ],
  },
  {
    id: 'w1',
    date: '2026-12-21',
    weekStart: '2026-12-21',
    exercises: [
      {
        exerciseId: 'ex-supino',
        name: 'Supino reto com barra',
        muscleGroup: 'chest',
        targetSets: 3,
        targetReps: '8-12',
        restSeconds: 90,
        substitutedFrom: null,
        progressionDecision: 'pending',
        notes: '',
        sets: [
          {
            setNumber: 1,
            reps: 10,
            weightKg: 57.5,
            rpe: 8,
            rir: 2,
            restSeconds: 90,
            completed: true,
            isWarmup: false,
            notes: '',
          },
          {
            setNumber: 2,
            reps: 10,
            weightKg: 57.5,
            rpe: 8,
            rir: 2,
            restSeconds: 90,
            completed: true,
            isWarmup: false,
            notes: '',
          },
        ],
      },
    ],
  },
];

describe('training-workout.rules (Fase 19 — Fatia 4)', () => {
  it('interpreta faixas de repetições e estima 1RM de Epley corretamente', () => {
    expect(parseTargetRepRange('8-12')).toEqual({ min: 8, max: 12 });
    expect(parseTargetRepRange('10')).toEqual({ min: 10, max: 10 });
    expect(parseTargetRepRange('livre')).toEqual({ min: 8, max: 12 });
    expect(estimateEpley1Rm(100, 1)).toBe(100);
    expect(estimateEpley1Rm(100, 6)).toBe(120);
    expect(estimateEpley1Rm(0, 10)).toBe(0);
  });

  it('extrai a última marca e sugere dupla progressão com regra visível (+2.5kg superior, +5kg inferior)', () => {
    const supinoMark = extractExerciseLastMark(
      { exerciseId: 'ex-supino', name: 'Supino reto com barra' },
      sampleWorkoutsDesc,
    );
    expect(supinoMark?.summary).toContain('3×12 @ 60 kg');

    const supinoSug = buildProgressionSuggestion({
      exerciseId: 'ex-supino',
      name: 'Supino reto com barra',
      muscleGroup: 'chest',
      targetSets: 3,
      targetReps: '8-12',
      isDeloadWeek: false,
      lastMark: supinoMark,
      recentPain: false,
    });
    expect(supinoSug.action).toBe('increase_load');
    expect(supinoSug.deltaKg).toBe(2.5);
    expect(supinoSug.suggestedWeightKg).toBe(62.5);
    expect(supinoSug.ruleLabel).toContain('+2.5 kg');

    const agachaMark = extractExerciseLastMark(
      { exerciseId: 'ex-agacha', name: 'Agachamento livre' },
      sampleWorkoutsDesc,
    );
    const agachaSug = buildProgressionSuggestion({
      exerciseId: 'ex-agacha',
      name: 'Agachamento livre',
      muscleGroup: 'quads',
      targetSets: 3,
      targetReps: '6-8',
      isDeloadWeek: false,
      lastMark: agachaMark,
      recentPain: false,
    });
    expect(agachaSug.action).toBe('increase_load');
    expect(agachaSug.deltaKg).toBe(5);
    expect(agachaSug.suggestedWeightKg).toBe(105);
  });

  it('bloqueia aumento de carga em semana leve (deload) ou com dor recente', () => {
    const mark = extractExerciseLastMark(
      { exerciseId: 'ex-supino', name: 'Supino reto com barra' },
      sampleWorkoutsDesc,
    );
    const deload = buildProgressionSuggestion({
      exerciseId: 'ex-supino',
      name: 'Supino reto com barra',
      muscleGroup: 'chest',
      targetSets: 3,
      targetReps: '8-12',
      isDeloadWeek: true,
      lastMark: mark,
      recentPain: false,
    });
    expect(deload.action).toBe('deload');
    expect(deload.suggestedWeightKg).toBe(48);

    const pain = buildProgressionSuggestion({
      exerciseId: 'ex-supino',
      name: 'Supino reto com barra',
      muscleGroup: 'chest',
      targetSets: 3,
      targetReps: '8-12',
      isDeloadWeek: false,
      lastMark: mark,
      recentPain: true,
    });
    expect(pain.action).toBe('hold_or_reduce');
    expect(pain.suggestedWeightKg).toBe(54);
  });

  it('sugere +1 rep no meio da faixa e consolidação quando RPE alto', () => {
    const midMark = {
      exerciseKey: 'name:remada',
      exerciseName: 'Remada',
      date: '2026-12-28',
      workingSets: 3,
      topWeightKg: 40,
      minReps: 9,
      maxReps: 10,
      avgRpe: 8,
      avgRir: 2,
      summary: '3×9-10 @ 40 kg · RPE 8',
    };
    const incRep = buildProgressionSuggestion({
      exerciseId: null,
      name: 'Remada',
      muscleGroup: 'back',
      targetSets: 3,
      targetReps: '8-12',
      isDeloadWeek: false,
      lastMark: midMark,
      recentPain: false,
    });
    expect(incRep.action).toBe('increase_reps');
    expect(incRep.suggestedReps).toBe('10');

    const hard = buildProgressionSuggestion({
      exerciseId: null,
      name: 'Remada',
      muscleGroup: 'back',
      targetSets: 3,
      targetReps: '8-12',
      isDeloadWeek: false,
      lastMark: { ...midMark, avgRpe: 9.5, avgRir: 0 },
      recentPain: false,
    });
    expect(hard.action).toBe('hold');
  });

  it('calcula volume semanal por grupo muscular com delta e recordes/evolução por exercício', () => {
    const asc = [...sampleWorkoutsDesc].reverse();
    const vol = computeWeeklyMuscleVolume(asc, '2026-12-28');
    const chest = vol.find((v) => v.muscleGroup === 'chest');
    expect(chest).toMatchObject({ sets: 3, previousWeekSets: 2, deltaSets: 1, volumeKg: 2160 });

    const records = computeExerciseRecordsAndEvolution(asc);
    const supino = records.find((r) => r.exerciseName === 'Supino reto com barra');
    expect(supino?.sessionsCount).toBe(2);
    expect(supino?.maxWeightKg).toBe(60);
    expect(supino?.history).toHaveLength(2);
  });

  it('avalia dor com segurança sem diagnosticar e recomenda profissional em dor aguda ou persistente', () => {
    const moderate = evaluatePainSafety(
      { date: '2026-12-30', bodyArea: 'shoulder', severity: 'moderate', exerciseName: 'Supino' },
      [{ date: '2026-12-30', bodyArea: 'shoulder', severity: 'moderate', exerciseName: 'Supino' }],
      ['Supino com halteres', 'Flexão'],
    );
    expect(moderate.level).toBe('stop_or_swap');
    expect(moderate.recommendProfessional).toBe(false);
    expect(moderate.suggestedSubstitutes).toEqual(['Supino com halteres', 'Flexão']);
    expect(moderate.disclaimer).toBe(NON_DIAGNOSTIC_DISCLAIMER);

    const persistent = evaluatePainSafety(
      { date: '2026-12-30', bodyArea: 'knee', severity: 'mild', exerciseName: 'Agachamento' },
      [
        { date: '2026-12-30', bodyArea: 'knee', severity: 'mild', exerciseName: 'Agachamento' },
        { date: '2026-12-24', bodyArea: 'knee', severity: 'mild', exerciseName: 'Agachamento' },
      ],
      [],
    );
    expect(persistent.level).toBe('seek_professional');
    expect(persistent.recommendProfessional).toBe(true);
    expect(persistent.recentOccurrencesIn14d).toBe(2);

    const sharp = evaluatePainSafety(
      { date: '2026-12-30', bodyArea: 'lower_back', severity: 'sharp', exerciseName: 'RDL' },
      [{ date: '2026-12-30', bodyArea: 'lower_back', severity: 'sharp', exerciseName: 'RDL' }],
      [],
    );
    expect(sharp.level).toBe('seek_professional');
    expect(sharp.recommendProfessional).toBe(true);
  });
});
