import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { InMemoryTaskRepository } from '../../../helpers/repositories';
import { TasksHabitsService } from '../../../../../src/tasks/services/monitoring/habits.service';
import { absencesOf } from '../../../helpers/absences';
import { AbsenceCalendar } from '@src/shared/absence/absence-calendar.service';
import type { DaySpan } from '@src/shared/absence/absence.util';

describe('TasksHabitsService', () => {
  let service: TasksHabitsService;
  let tasks: InMemoryTaskRepository;
  let away: DaySpan[];

  const validParentId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();
    away = [];

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TasksHabitsService,
        { provide: TaskRepository, useValue: tasks },
        { provide: AbsenceCalendar, useValue: absencesOf(away) },
      ],
    }).compile();

    service = module.get<TasksHabitsService>(TasksHabitsService);
  });

  describe('getStreakData', () => {
    it('deve rejeitar ID invalido de recorrencia', async () => {
      await expect(service.getStreakData('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('deve retornar metricas zeradas se a serie estiver vazia', async () => {
      expect(await service.getStreakData(validParentId)).toEqual({
        currentStreak: 0,
        longestStreak: 0,
        aderencePercent: 0,
        lastCompletedDate: null,
        completedCount: 0,
        skippedCount: 0,
        missedCount: 0,
      });
    });

    it('deve calcular streaks e taxa de adesao só com as ocorrências da série', async () => {
      const rule = { frequency: 'daily', interval: 1 };
      tasks.seed(
        {
          id: validParentId,
          recurringRule: rule,
          isConcluded: true,
          recurringState: 'completed',
          statusUpdatedAt: new Date('2026-05-01'),
          deadline: new Date('2026-05-01'),
        },
        {
          parentRecurringId: validParentId,
          isConcluded: true,
          recurringState: 'completed',
          statusUpdatedAt: new Date('2026-05-02'),
          deadline: new Date('2026-05-02'),
        },
        {
          parentRecurringId: validParentId,
          recurringState: 'pending',
          deadline: new Date('2026-05-03'),
        },
        // de outra série: não conta
        { parentRecurringId: new Types.ObjectId().toString(), recurringState: 'skipped' },
      );

      const streak = await service.getStreakData(validParentId);
      expect(streak.longestStreak).toBe(2);
      expect(streak.aderencePercent).toBeGreaterThan(0);
    });
  });

  it('data perdida numa ausência não quebra a sequência nem baixa a aderência', async () => {
    const rule = { frequency: 'daily', interval: 1 };
    const occurrence = (day: number, over: object = {}) => ({
      parentRecurringId: validParentId,
      isRecurringInstance: true,
      recurringRule: rule,
      recurringDate: new Date(`2026-05-0${day}T12:00:00Z`),
      deadline: new Date(`2026-05-0${day}T12:00:00Z`),
      isConcluded: true,
      recurringState: 'completed' as const,
      ...over,
    });
    // feito nos dias 1 e 7; as datas de 2 a 6 passaram em branco
    tasks.seed(occurrence(1), occurrence(7, { recurringMissedBefore: 5 }));
    expect(await service.getStreakData(validParentId)).toMatchObject({
      currentStreak: 1,
      missedCount: 5,
    });
    away.push({ from: '2026-05-02', to: '2026-05-05' });
    expect(await service.getStreakData(validParentId)).toMatchObject({ missedCount: 1 });
    away.push({ from: '2026-05-06', to: '2026-05-06' });
    expect(await service.getStreakData(validParentId)).toMatchObject({
      currentStreak: 2,
      missedCount: 0,
      aderencePercent: 100,
    });
  });

  describe('getHabitsDashboard', () => {
    it('monta o painel só com hábitos', async () => {
      tasks.seed(
        { name: 'Habito 1', status: 'todo', microTaskType: 'habit' },
        { name: 'Tarefa comum', status: 'todo' },
      );

      const dashboard = await service.getHabitsDashboard();
      expect(dashboard.habits.map((h) => h.name)).toEqual(['Habito 1']);
    });

    it('conta a série como um hábito só, com a ocorrência aberta e a situação', async () => {
      const rule = { frequency: 'daily', interval: 1 };
      const day = 86_400_000;
      tasks.seed(
        { id: validParentId, name: 'Ler', recurringRule: rule, seriesStatus: 'paused' },
        {
          parentRecurringId: validParentId,
          isRecurringInstance: true,
          recurringRule: rule,
          isConcluded: true,
          recurringState: 'completed',
          status: 'done',
          deadline: new Date(Date.now() - day),
        },
        {
          id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
          parentRecurringId: validParentId,
          isRecurringInstance: true,
          recurringRule: rule,
          shelf: 'paused',
        },
      );

      const dashboard = await service.getHabitsDashboard();
      expect(dashboard).toMatchObject({ totalHabits: 1, activeHabits: 0, dueTodayCount: 0 });
      expect(dashboard.habits[0]).toMatchObject({
        id: validParentId,
        taskId: 'aaaaaaaaaaaaaaaaaaaaaaaa',
        name: 'Ler',
        state: 'paused',
        currentStreak: 1,
      });
    });

    it('deve capturar erro e lancar BadRequestException', async () => {
      jest.spyOn(tasks, 'find').mockRejectedValue(new Error('DB Error'));

      await expect(service.getHabitsDashboard()).rejects.toThrow(BadRequestException);
    });
  });
});
