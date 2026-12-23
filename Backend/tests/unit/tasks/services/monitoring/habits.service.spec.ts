import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { InMemoryTaskRepository } from '../../../helpers/repositories';
import { TasksHabitsService } from '../../../../../src/tasks/services/monitoring/habits.service';

describe('TasksHabitsService', () => {
  let service: TasksHabitsService;
  let tasks: InMemoryTaskRepository;

  const validParentId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();

    const module: TestingModule = await Test.createTestingModule({
      providers: [TasksHabitsService, { provide: TaskRepository, useValue: tasks }],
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
