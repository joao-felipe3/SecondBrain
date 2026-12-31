import {
  classifyWorkoutIntensity,
  computeTrainingDayImpact,
  estimateWorkoutEnergyCost,
} from '@src/training/training-integration.rules';
import { TrainingService } from '@src/training/training.service';
import type { MicrocycleSessionData } from '@src/training/training.types';
import { DomainEvents, HealthPlanActionEvent } from '@src/shared/events';

function makeSession(overrides: Partial<MicrocycleSessionData> = {}): MicrocycleSessionData {
  return {
    id: 'sess-1',
    date: '2026-05-11',
    dayOfWeek: 1,
    title: 'Treino A — Pernas Pesado',
    kind: 'strength',
    plannedMinute: 18 * 60,
    durationMinutes: 65,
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

describe('training-integration.rules (Fase 19 — Item 29)', () => {
  it('reduz capacidade em 25%, estima custo de Energia e cria janela sem foco profundo após treino pesado', () => {
    const impact = computeTrainingDayImpact({
      date: '2026-05-11',
      plannedSessions: [makeSession()],
      loggedWorkouts: [],
      isDeloadWeek: false,
    });

    expect(impact.hasTraining).toBe(true);
    expect(impact.hasHeavyTraining).toBe(true);
    expect(impact.isRecoveryOrRestDay).toBe(false);
    expect(impact.workCapacityFactor).toBe(0.75);
    expect(impact.reservedMinutes).toBe(95); // 65 + 30 min transição
    expect(impact.unreservedMinutes).toBe(95);
    expect(impact.energyCost).toBeGreaterThanOrEqual(20);
    expect(impact.avoidDeepFocusWindow).not.toBeNull();
    expect(impact.avoidDeepFocusWindow?.startMinute).toBe(19 * 60 + 5);
    expect(impact.avoidDeepFocusWindow?.endMinute).toBe(20 * 60 + 35);
    expect(impact.avoidDeepFocusWindow?.label).toContain('19:05–20:35');
  });

  it('não desconta unreservedMinutes quando sessão já está reservada na Rotina Invisível', () => {
    const impact = computeTrainingDayImpact({
      date: '2026-05-11',
      plannedSessions: [
        makeSession({
          intensity: 'medium',
          kind: 'hypertrophy',
          durationMinutes: 50,
          routineCommitmentId: 'c1',
        }),
      ],
      loggedWorkouts: [],
      isDeloadWeek: false,
    });

    expect(impact.hasHeavyTraining).toBe(false);
    expect(impact.workCapacityFactor).toBe(0.9);
    expect(impact.reservedMinutes).toBe(80);
    expect(impact.unreservedMinutes).toBe(0);
    expect(impact.avoidDeepFocusWindow).toBeNull();
  });

  it('lê a hora do treino registrado no fuso do aparelho, não em UTC', () => {
    const impact = computeTrainingDayImpact({
      date: '2026-12-30',
      plannedSessions: [],
      loggedWorkouts: [
        {
          id: 'w1',
          title: 'Pernas',
          kind: 'strength',
          durationMinutes: 60,
          sessionRpe: 9,
          finishedAt: '2026-12-30T22:00:00.000Z',
          microcycleSessionId: null,
        },
      ],
      isDeloadWeek: false,
      tzOffsetMinutes: 180,
    });
    expect(impact.avoidDeepFocusWindow?.startMinute).toBe(19 * 60);
  });

  it('trata dia de recuperação/descanso sem reduzir capacidade nem gastar Energia', () => {
    const impact = computeTrainingDayImpact({
      date: '2026-05-12',
      plannedSessions: [makeSession({ kind: 'recovery', intensity: 'light', durationMinutes: 30 })],
      loggedWorkouts: [],
      isDeloadWeek: true,
    });

    expect(impact.hasTraining).toBe(false);
    expect(impact.isRecoveryOrRestDay).toBe(true);
    expect(impact.workCapacityFactor).toBe(1);
    expect(impact.energyCost).toBe(0);
    expect(impact.reservedMinutes).toBe(0);
    expect(impact.avoidDeepFocusWindow).toBeNull();
  });

  it('classifica RPE >= 8 como treino pesado e limita custo de energia a 25', () => {
    expect(classifyWorkoutIntensity('hypertrophy', 50, 8.5)).toBe('heavy');
    expect(estimateWorkoutEnergyCost('strength', 90, 9, 'heavy')).toBe(24);
    expect(estimateWorkoutEnergyCost('recovery', 40, 3, 'light')).toBe(0);
  });
});

describe('TrainingService — descanso planejado (Item 32)', () => {
  it('publica HealthPlanActionEvent planned_rest_day ao confirmar descanso do plano', async () => {
    const publish = jest.fn();
    const svc = new TrainingService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
      undefined,
      undefined,
      undefined,
      { publish } as never,
    );

    const res = await svc.markRestDayDone('user-1', '2026-05-12', 'Mobilidade leve');
    expect(res.recorded).toBe(true);
    expect(res.date).toBe('2026-05-12');
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish).toHaveBeenCalledWith(
      DomainEvents.HealthPlanAction,
      expect.any(HealthPlanActionEvent),
    );
    const ev = publish.mock.calls[0][1] as HealthPlanActionEvent;
    expect(ev.planAction.action).toBe('planned_rest_day');
    expect(ev.planAction.refId).toBe('rest:2026-05-12');
  });
});
