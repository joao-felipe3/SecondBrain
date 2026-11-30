import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { ProjectStatsService } from '../../../../src/projects/services/execution/project-stats.service';
import { ProjectProgress } from '../../../../src/projects/schemas/project-progress.schema';
import { Types } from 'mongoose';

describe('ProjectStatsService', () => {
  let service: ProjectStatsService;
  let mockProjectModel: any;
  let mockTaskModel: any;

  let mockWbsModel: any;
  let mockProgressModel: any;

  const validProjectId = new Types.ObjectId().toString();
  const lean = (value: unknown) => ({ lean: jest.fn().mockResolvedValue(value) });
  const savable = (over: Record<string, unknown> = {}) => ({
    plannedHours: 0,
    totalHoursWorked: 0,
    progressPercentage: 0,
    save: jest.fn().mockImplementation(function (this: any) {
      return Promise.resolve(this);
    }),
    ...over,
  });

  beforeEach(async () => {
    mockProjectModel = {
      findById: jest.fn(),
    };

    mockTaskModel = {
      find: jest.fn().mockReturnValue({
        exec: jest.fn().mockResolvedValue([
          { pomodorosPlanned: 4, experience: 20, prize: 10 },
          { pomodorosPlanned: 2, experience: 10, prize: 5 },
        ]),
      }),
    };

    mockWbsModel = { find: jest.fn().mockReturnValue(lean([])) };
    mockProgressModel = { find: jest.fn().mockReturnValue(lean([])) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectStatsService,
        { provide: getModelToken('Project'), useValue: mockProjectModel },
        { provide: getModelToken('Task'), useValue: mockTaskModel },
        { provide: getModelToken('WBSNode'), useValue: mockWbsModel },
        { provide: getModelToken(ProjectProgress.name), useValue: mockProgressModel },
      ],
    }).compile();

    service = module.get<ProjectStatsService>(ProjectStatsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('recalculateProjectStats', () => {
    it('deve retornar null para ID de projeto inválido', async () => {
      const result = await service.recalculateProjectStats('invalid-id');
      expect(result).toBeNull();
    });

    it('deve retornar null se projeto não for encontrado', async () => {
      mockProjectModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(null) });

      const result = await service.recalculateProjectStats(validProjectId);
      expect(result).toBeNull();
    });

    it('deve recalcular estatísticas do projeto e salvar', async () => {
      const mockProject = {
        _id: validProjectId,
        plannedHours: 0,
        experience: 0,
        reward: 0,
        totalHoursWorked: 1.5,
        progressPercentage: 0,
        save: jest.fn().mockImplementation(function (this: any) {
          return Promise.resolve(this);
        }),
      };

      mockProjectModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockProject),
      });

      const result = await service.recalculateProjectStats(validProjectId);

      expect(result).not.toBeNull();
      expect(result?.plannedHours).toBe(3); // (4 + 2) * 0.5 = 3h
      expect(result?.experience).toBe(30); // 20 + 10 = 30
      expect(result?.reward).toBe(15); // 10 + 5 = 15
      expect(result?.progressPercentage).toBe(50); // 1.5h / 3h * 100 = 50%
      expect(mockProject.save).toHaveBeenCalled();
    });

    it('deve definir progressPercentage como 0 quando plannedHours for 0', async () => {
      mockTaskModel.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([]),
      });

      const mockProject = {
        _id: validProjectId,
        plannedHours: 0,
        totalHoursWorked: 0,
        save: jest.fn().mockImplementation(function (this: any) {
          return Promise.resolve(this);
        }),
      };

      mockProjectModel.findById.mockReturnValue({
        exec: jest.fn().mockResolvedValue(mockProject),
      });

      const result = await service.recalculateProjectStats(validProjectId);

      expect(result?.progressPercentage).toBe(0);
    });
  });

  describe('com WBS (Rolling Wave)', () => {
    beforeEach(() => {
      // projeto de 100h; só 3h viraram tarefas (as do horizonte)
      mockWbsModel.find.mockReturnValue(
        lean([
          { _id: 'raiz', name: 'Chinês', estimatedHours: 100 },
          { _id: 'p1', name: 'Anki', parentId: 'raiz', estimatedHours: 60 },
          { _id: 'p2', name: 'Fala', parentId: 'raiz', estimatedHours: 40 },
        ]),
      );
      mockTaskModel.find.mockReturnValue({
        exec: jest.fn().mockResolvedValue([
          { parentWbsNodeId: 'p1', pomodorosPlanned: 4, isConcluded: true },
          { parentWbsNodeId: 'p1', pomodorosPlanned: 2, isConcluded: false },
        ]),
      });
    });

    it('mede o progresso contra o projeto inteiro, não contra as tarefas existentes', async () => {
      const project = savable({ totalHoursWorked: 2 });
      mockProjectModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(project) });

      const result = await service.recalculateProjectStats(validProjectId);

      expect(result?.plannedHours).toBe(100);
      expect(result?.progressPercentage).toBe(2);
    });

    it('sessões registradas num pacote contam como feito; as de tarefas não contam em dobro', async () => {
      mockProgressModel.find.mockReturnValue(
        lean([
          { source: 'manual', wbsNodeId: 'p2', completedHours: 3 },
          { source: 'manual', completedHours: 5 },
          { source: 'completion', completedHours: 2 },
        ]),
      );
      const project = savable();
      mockProjectModel.findById.mockReturnValue({ exec: jest.fn().mockResolvedValue(project) });

      const result = await service.recalculateProjectStats(validProjectId);

      expect(result?.progressPercentage).toBe(5); // 2h de tarefa + 3h de fala
    });

    it('somar horas recalcula o progresso e nunca fica negativo', async () => {
      const project = savable({ totalHoursWorked: 1 });
      mockProjectModel.findById.mockReturnValue(
        Object.assign(Promise.resolve(project), { exec: () => Promise.resolve(project) }),
      );

      const result = await service.incrementHoursWorked(validProjectId, -5);

      expect(result.totalHoursWorked).toBe(0);
      expect(result.plannedHours).toBe(100);
    });
  });
});
