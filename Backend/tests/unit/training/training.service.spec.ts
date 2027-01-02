import { model } from 'mongoose';
import { TrainingMicrocycleSchema } from '../../../src/training/schemas/training-microcycle.schema';
import { TrainingService } from '../../../src/training/training.service';
import type { RoutineService } from '../../../src/routine/routine.service';
import type { CommitmentsService } from '../../../src/routine/commitments/commitments.service';

function makeQuery<T>(value: T) {
  return {
    sort: jest.fn().mockReturnThis(),
    lean: jest.fn().mockReturnThis(),
    exec: jest.fn().mockResolvedValue(value),
  };
}

describe('TrainingService (Fase 19 — Fatia 3)', () => {
  const exerciseModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    findOneAndUpdate: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    deleteMany: jest.fn(),
  };

  const macroModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    updateMany: jest.fn(),
    create: jest.fn(),
    deleteOne: jest.fn(),
    deleteMany: jest.fn(),
  };

  const microModel = {
    find: jest.fn(),
    findOne: jest.fn(),
    create: jest.fn(),
    deleteMany: jest.fn(),
  };

  const routineMock = {
    inForce: jest.fn().mockResolvedValue([]),
    commitmentsBetween: jest.fn().mockResolvedValue([]),
  } as unknown as RoutineService;

  const commitmentsMock = {
    create: jest.fn(),
    update: jest.fn(),
  } as unknown as CommitmentsService;

  let service: TrainingService;

  beforeEach(() => {
    jest.clearAllMocks();
    (routineMock.inForce as jest.Mock).mockResolvedValue([]);
    (routineMock.commitmentsBetween as jest.Mock).mockResolvedValue([]);
    service = new TrainingService(
      exerciseModel as never,
      macroModel as never,
      microModel as never,
      routineMock,
      { getState: jest.fn().mockResolvedValue({ tzOffsetMinutes: 180 }) } as never,
      commitmentsMock,
    );
  });

  it('carrega catálogo base de exercícios sem duplicar os já cadastrados', async () => {
    exerciseModel.find
      .mockReturnValueOnce(makeQuery([{ _id: 'e1', name: 'Agachamento livre', muscleGroup: 'quads' }]))
      .mockReturnValueOnce(makeQuery([{ _id: 'e1', name: 'Agachamento livre', muscleGroup: 'quads' }]));
    exerciseModel.create.mockResolvedValue({ toObject: () => ({ _id: 'e2', name: 'Supino' }) });

    const res = await service.seedExercises('u1');
    expect(res.added).toBe(7); // 8 seeds - 1 já existente
    expect(exerciseModel.create).toHaveBeenCalledTimes(7);
  });

  it('adiciona mesociclo com semanas e semana leve automática em um macrociclo', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const macroDoc = {
      _id: '64b000000000000000000010',
      title: 'Temporada 2027',
      goal: 'Força geral',
      startDate: '2026-12-28',
      targetDate: '2027-03-28',
      active: true,
      notes: '',
      mesocycles: [] as unknown[],
      save,
      toObject() {
        return {
          _id: this._id,
          title: this.title,
          goal: this.goal,
          startDate: this.startDate,
          targetDate: this.targetDate,
          active: this.active,
          notes: this.notes,
          mesocycles: this.mesocycles,
        };
      },
    };
    macroModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(macroDoc) });

    const updated = await service.addMesocycle('u1', '64b000000000000000000010', {
      title: 'Bloco Força',
      focus: 'strength',
      weeksCount: 4,
      targetSessions: 3,
      includeDeload: true,
    });

    expect(save).toHaveBeenCalledTimes(1);
    expect(updated.mesocycles).toHaveLength(1);
    expect(updated.mesocycles[0].weeks).toHaveLength(4);
    expect(updated.mesocycles[0].weeks[3].isDeload).toBe(true);
  });

  it('remarca sessão avaliando descanso de 48h e reserva na Rotina Invisível', async () => {
    const save = jest.fn().mockResolvedValue(undefined);
    const microDoc = {
      _id: 'micro-1',
      weekStart: '2026-12-28',
      macrocycleId: null,
      mesocycleId: null,
      mesocycleTitle: null,
      weekIntensity: 'medium',
      isDeload: false,
      notes: '',
      sessions: [
        {
          id: 's1',
          date: '2026-12-28',
          dayOfWeek: 1,
          title: 'Pernas A',
          kind: 'hypertrophy',
          plannedMinute: 1080,
          durationMinutes: 60,
          intensity: 'heavy',
          muscleGroups: ['quads'],
          plannedExercises: [],
          status: 'planned',
          routineHint: null,
          routineCommitmentId: null,
          recoveryWarning: null,
          notes: '',
        },
        {
          id: 's2',
          date: '2026-12-31',
          dayOfWeek: 4,
          title: 'Pernas B',
          kind: 'hypertrophy',
          plannedMinute: 1080,
          durationMinutes: 60,
          intensity: 'heavy',
          muscleGroups: ['quads'],
          plannedExercises: [],
          status: 'planned',
          routineHint: null,
          routineCommitmentId: null,
          recoveryWarning: null,
          notes: '',
        },
      ],
      save,
      toObject() {
        return { ...this };
      },
    };

    macroModel.findOne.mockReturnValue(makeQuery(null));
    microModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(microDoc) });
    (commitmentsMock.create as jest.Mock).mockResolvedValue({ id: 'comm-99' });

    const res = await service.rescheduleSession('u1', 's2', {
      weekStart: '2026-12-28',
      targetDate: '2026-12-29',
    });
    expect(res.recoveryCheck.ok).toBe(false);
    expect(res.recoveryCheck.suggestedAlternativeDate).toBe('2026-12-30');

    const reserved = await service.reserveSessionInRoutine('u1', 's1', '2026-12-28');
    expect(commitmentsMock.create).toHaveBeenCalledTimes(1);
    expect(reserved.sessions.find((s) => s.id === 's1')?.routineCommitmentId).toBe('comm-99');
  });

  it('atualiza uma sessão de uma semana com vários treinos, num documento lido do Mongoose', async () => {
    const session = (id: string, date: string, dayOfWeek: number) => ({
      id,
      date,
      dayOfWeek,
      title: id,
      kind: 'strength',
      plannedExercises: [{ name: 'Agachamento', muscleGroup: 'quads', targetSets: 4 }],
    });
    const micro = model('TrainingMicrocycleSpec', TrainingMicrocycleSchema).hydrate({
      _id: '6b383b951df719b9b3069e5f',
      userId: 'u1',
      weekStart: '2026-12-28',
      sessions: [session('s1', '2026-12-28', 0), session('s2', '2026-12-30', 2)],
    });
    jest.spyOn(micro, 'save').mockResolvedValue(micro);
    macroModel.findOne.mockReturnValue(makeQuery(null));
    microModel.findOne.mockReturnValue({ exec: jest.fn().mockResolvedValue(micro) });

    const week = await service.updateMicrocycleSession('u1', 's2', {
      weekStart: '2026-12-28',
      status: 'skipped',
    });

    expect(week.sessions.map((s) => [s.id, s.date, s.status])).toEqual([
      ['s1', '2026-12-28', 'planned'],
      ['s2', '2026-12-30', 'skipped'],
    ]);
    expect(week.sessions[1]?.plannedExercises[0]).toMatchObject({ name: 'Agachamento', targetSets: 4 });
  });
});
