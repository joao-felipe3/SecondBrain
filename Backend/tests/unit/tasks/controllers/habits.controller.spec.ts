import { Test, TestingModule } from '@nestjs/testing';
import { HabitsController } from '../../../../src/tasks/controllers/habits.controller';
import { TasksHabitsService } from '../../../../src/tasks/services/monitoring/habits.service';
import { GetHabitsDashboardDto } from '../../../../src/tasks/dto/monitoring/get-habits-dashboard.dto';

describe('HabitsController', () => {
  let controller: HabitsController;
  let tasksService: TasksHabitsService;

  const mockDashboardResponse = {
    totalHabits: 3,
    activeStreaks: 2,
    habits: [],
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      controllers: [HabitsController],
      providers: [
        {
          provide: TasksHabitsService,
          useValue: {
            getHabitsDashboard: jest.fn().mockResolvedValue(mockDashboardResponse),
          },
        },
      ],
    }).compile();

    controller = module.get<HabitsController>(HabitsController);
    tasksService = module.get(TasksHabitsService);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('getHabitsDashboard', () => {
    it('deve retornar o dashboard de hábitos', async () => {
      const query: GetHabitsDashboardDto = { projectId: 'proj-123' };
      const result = await controller.getHabitsDashboard(query);

      expect(result).toEqual(mockDashboardResponse);
      expect(tasksService.getHabitsDashboard).toHaveBeenCalledWith(query);
    });
  });
});
