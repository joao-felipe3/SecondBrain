import { TrainingWorkoutService } from '../../../src/training/training-workout.service';

function makeQueryMock<T>(value: T) {
  return {
    sort: jest.fn().mockReturnThis(),
    limit: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

describe('TrainingWorkoutService (Fase 19 — Fatia 4)', () => {
  const workoutDoc = {
    _id: '507f1f77bcf86cd799439011',
    userId: 'u1',
    clientId: 'offline-1',
    date: '2026-12-28',
    weekStart: '2026-12-28',
    title: 'Treino A',
    kind: 'hypertrophy',
    microcycleWeekStart: '2026-12-28',
    microcycleSessionId: 's1',
    durationMinutes: 50,
    startedAt: null,
    finishedAt: '2026-12-28T19:00:00.000Z',
    sessionRpe: 8,
    exercises: [
      {
        exerciseId: '507f1f77bcf86cd799439022',
        name: 'Supino reto com barra',
        muscleGroup: 'chest',
        targetSets: 3,
        targetReps: '8-12',
        restSeconds: 90,
        substitutedFrom: null,
        progressionDecision: 'accepted',
        notes: '',
        sets: [
          {
            setNumber: 1,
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
    ],
    cardio: {
      modality: 'Corrida Zona 2',
      durationMinutes: 30,
      distanceKm: 4.5,
      zone: 'z2',
      avgHeartRateBpm: 138,
      maxHeartRateBpm: 149,
      steps: 4200,
      source: 'fit3_health_connect',
      notes: '',
    },
    notes: '',
  };

  function createService() {
    const workoutModel = {
      find: jest.fn(() => makeQueryMock([workoutDoc])),
      findOne: jest.fn(() => makeQueryMock(null)),
      create: jest.fn(async (data: Record<string, unknown>) => ({
        toObject: () => ({ _id: '507f1f77bcf86cd799439011', ...data }),
      })),
      findOneAndDelete: jest.fn(() => ({ exec: jest.fn().mockResolvedValue(workoutDoc) })),
      deleteMany: jest.fn(() => ({ exec: jest.fn().mockResolvedValue({ deletedCount: 2 }) })),
    };

    const painDoc = {
      _id: '507f1f77bcf86cd799439033',
      userId: 'u1',
      date: '2026-12-30',
      bodyArea: 'shoulder',
      exerciseId: '507f1f77bcf86cd799439022',
      exerciseName: 'Supino reto com barra',
      workoutLogId: null,
      severity: 'moderate',
      sensation: 'joint_discomfort',
      actionTaken: 'stopped_exercise',
      notes: '',
    };

    const painModel = {
      find: jest.fn(() => makeQueryMock([painDoc])),
      create: jest.fn(async (data: Record<string, unknown>) => ({
        toObject: () => ({ _id: '507f1f77bcf86cd799439033', ...data }),
      })),
      findOneAndDelete: jest.fn(() => ({ exec: jest.fn().mockResolvedValue(painDoc) })),
      deleteMany: jest.fn(() => ({ exec: jest.fn().mockResolvedValue({ deletedCount: 1 }) })),
    };

    const exerciseModel = {
      findOne: jest.fn(() =>
        makeQueryMock({
          _id: '507f1f77bcf86cd799439022',
          name: 'Supino reto com barra',
          substitutes: ['Supino reto com halteres', 'Flexão'],
        }),
      ),
      find: jest.fn(() => makeQueryMock([])),
    };

    const macroModel = {
      findOne: jest.fn(() => makeQueryMock(null)),
    };

    const microDoc = {
      sessions: [{ id: 's1', status: 'planned' }],
      save: jest.fn().mockResolvedValue(undefined),
    };
    const microModel = {
      findOne: jest.fn(() => ({ exec: jest.fn().mockResolvedValue(microDoc) })),
    };

    const service = new TrainingWorkoutService(
      workoutModel as never,
      painModel as never,
      exerciseModel as never,
      macroModel as never,
      microModel as never,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
    );

    return { service, workoutModel, painModel, microDoc };
  }

  it('salva sessão idempotente por clientId e marca sessão do microciclo como concluída', async () => {
    const { service, workoutModel, microDoc } = createService();

    const created = await service.createWorkout('u1', {
      clientId: 'offline-1',
      title: 'Treino A',
      date: '2026-12-28',
      microcycleWeekStart: '2026-12-28',
      microcycleSessionId: 's1',
      exercises: [
        {
          name: 'Supino reto com barra',
          muscleGroup: 'chest',
          sets: [{ setNumber: 1, reps: 10, weightKg: 60 }],
        },
      ],
    });
    expect(created.title).toBe('Treino A');
    expect(microDoc.sessions[0]?.status).toBe('done');
    expect(microDoc.save).toHaveBeenCalledTimes(1);

    // Retry com mesmo clientId devolve existente sem duplicar
    workoutModel.findOne.mockReturnValueOnce(makeQueryMock(workoutDoc));
    const dup = await service.createWorkout('u1', {
      clientId: 'offline-1',
      title: 'Treino A',
      exercises: [],
    });
    expect(dup.id).toBe('507f1f77bcf86cd799439011');
    expect(workoutModel.create).toHaveBeenCalledTimes(1);
  });

  it('retorna analytics com volume semanal, PRs e resumo de cardio Fit3', async () => {
    const { service } = createService();
    const analytics = await service.getAnalytics('u1', '2026-12-28');
    expect(analytics.sessionsThisWeek).toBe(1);
    expect(analytics.totalWorkingSetsThisWeek).toBe(3);
    expect(analytics.cardioSummary.fit3SyncedCount).toBe(1);
    expect(analytics.cardioSummary.weekMinutes).toBe(30);
    expect(analytics.exerciseRecords[0]?.maxWeightKg).toBe(60);
  });

  it('gera preview de progressão e orientação segura de dor com substitutos do catálogo', async () => {
    const { service } = createService();

    const prev = await service.previewProgression('u1', {
      weekStart: '2026-12-28',
      exercises: [
        {
          exerciseId: '507f1f77bcf86cd799439022',
          name: 'Supino reto com barra',
          muscleGroup: 'chest',
          targetSets: 3,
          targetReps: '8-12',
        },
      ],
    });
    // Dor moderada recente no Supino reto com barra bloqueia subida automática de carga
    expect(prev.suggestions[0]?.action).toBe('hold_or_reduce');

    const painRes = await service.createPainLog('u1', {
      bodyArea: 'shoulder',
      exerciseId: '507f1f77bcf86cd799439022',
      exerciseName: 'Supino reto com barra',
      severity: 'moderate',
      sensation: 'joint_discomfort',
      actionTaken: 'stopped_exercise',
    });
    expect(painRes.guidance.level).toBe('stop_or_swap');
    expect(painRes.guidance.suggestedSubstitutes).toContain('Supino reto com halteres');

    const exported = await service.exportAll('u1');
    expect(exported.workoutLogs).toHaveLength(1);
    const deleted = await service.deleteAll('u1');
    expect(deleted).toEqual({ workoutLogs: 2, painLogs: 1 });
  });
});
