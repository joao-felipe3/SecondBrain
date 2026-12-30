import {
  buildMesocycleWeeks,
  evaluateRescheduleRecovery,
  findBestTrainingSlotInRoutine,
  findMesocycleWeekForDate,
  trainingMondayOf,
} from '../../../src/training/training.rules';
import type { RoutineBlockData } from '../../../src/routine/routine.util';
import type { MicrocycleSessionData } from '../../../src/training/training.types';

function makeSession(overrides: Partial<MicrocycleSessionData>): MicrocycleSessionData {
  return {
    id: 's1',
    date: '2026-12-28',
    dayOfWeek: 1,
    title: 'Treino A — Pernas',
    kind: 'hypertrophy',
    plannedMinute: 18 * 60,
    durationMinutes: 60,
    intensity: 'heavy',
    muscleGroups: ['quads', 'glutes'],
    plannedExercises: [],
    status: 'planned',
    routineHint: null,
    routineCommitmentId: null,
    recoveryWarning: null,
    notes: '',
    ...overrides,
  };
}

describe('training.rules (Fase 19 — Fatia 3)', () => {
  it('gera semanas do mesociclo com progressão e semana leve (deload) automática', () => {
    const weeks = buildMesocycleWeeks('2026-12-30', 4, 'hypertrophy', 4, true);
    expect(weeks).toHaveLength(4);
    expect(weeks[0].weekStart).toBe('2026-12-28');
    expect(weeks[2]).toMatchObject({ intensity: 'heavy', volumePercent: 115, isDeload: false });
    expect(weeks[3]).toMatchObject({ intensity: 'light', volumePercent: 60, isDeload: true });
  });

  it('localiza o mesociclo e semana corretos para uma data do microciclo', () => {
    const weeks = buildMesocycleWeeks('2026-12-28', 4, 'strength', 3, true);
    const ctx = findMesocycleWeekForDate(
      {
        id: 'm1',
        title: 'Temporada 2027',
        mesocycles: [
          {
            id: 'meso1',
            order: 1,
            title: 'Força Base',
            focus: 'strength',
            startDate: '2026-12-28',
            weeksCount: 4,
            notes: '',
            weeks,
          },
        ],
      },
      '2027-01-20', // 4ª semana (deload, segunda 2027-01-18)
    );
    expect(ctx?.mesocycleTitle).toBe('Força Base');
    expect(ctx?.week.weekNumber).toBe(4);
    expect(ctx?.week.isDeload).toBe(true);
    expect(trainingMondayOf('2027-01-20')).toBe('2027-01-18');
  });

  it('encaixa sessão no bloco de treino da Rotina Invisível ou na melhor janela livre', () => {
    const routineWithWorkout: RoutineBlockData[] = [
      {
        id: 'b1',
        name: 'Academia',
        kind: 'workout',
        daysOfWeek: [1],
        startMinute: 7 * 60 + 30,
        durationMinutes: 75,
      },
    ];
    const fromWorkout = findBestTrainingSlotInRoutine('2026-12-28', 60, routineWithWorkout, []);
    expect(fromWorkout.plannedMinute).toBe(7 * 60 + 30);
    expect(fromWorkout.routineHint).toContain('Academia');

    const routineWithoutWorkout: RoutineBlockData[] = [
      {
        id: 'b-work',
        name: 'Trabalho',
        kind: 'work',
        daysOfWeek: [1],
        startMinute: 9 * 60,
        durationMinutes: 9 * 60, // 09:00..18:00
      },
    ];
    const fromFreeWindow = findBestTrainingSlotInRoutine('2026-12-28', 60, routineWithoutWorkout, []);
    expect(fromFreeWindow.plannedMinute).toBe(18 * 60);
    expect(fromFreeWindow.routineHint).toContain('Janela livre');
  });

  it('avisa quando remarcação desrespeita 48h de descanso do mesmo grupo e sugere alternativa', () => {
    const monLegs = makeSession({ id: 's1', date: '2026-12-28', muscleGroups: ['quads', 'glutes'] });
    const thuLegs = makeSession({
      id: 's2',
      date: '2026-12-31',
      title: 'Treino B — Pernas',
      muscleGroups: ['quads'],
    });

    // Tentar remarcar Treino B para terça (24h depois de segunda) -> conflito de 48h!
    const check = evaluateRescheduleRecovery(thuLegs, '2026-12-29', '2026-12-28', [monLegs, thuLegs]);
    expect(check.ok).toBe(false);
    expect(check.warning).toContain('48h');
    expect(check.suggestedAlternativeDate).toBe('2026-12-30');

    // Remarcar para quarta (48h depois) -> sem conflito
    const okCheck = evaluateRescheduleRecovery(thuLegs, '2026-12-30', '2026-12-28', [monLegs, thuLegs]);
    expect(okCheck.ok).toBe(true);
    expect(okCheck.warning).toBeNull();
  });
});
