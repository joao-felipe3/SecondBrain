import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { GanttService } from '@src/projects/services/visualization/gantt.service';
import { ProjectWave } from '@src/projects/schemas/project-wave.schema';
import { CPMService } from '@src/tasks/services/dependencies/cpm.service';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { ProjectRepository } from '@src/projects/repositories/project.repository';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../../../helpers/repositories';

describe('GanttService', () => {
  let service: GanttService;
  let projects: InMemoryProjectRepository;
  let tasks: InMemoryTaskRepository;
  let mockWaveModel: { find: jest.Mock };
  let mockCpmService: {
    normalizeRelationship: jest.Mock;
    calculateCriticalPath: jest.Mock;
    getDependencies: jest.Mock;
  };

  const validProjectId = new Types.ObjectId().toString();

  beforeEach(async () => {
    projects = new InMemoryProjectRepository();
    tasks = new InMemoryTaskRepository();
    projects.seed({
      id: validProjectId,
      name: 'Projeto Teste',
      startDate: new Date('2026-01-01'),
      deadline: new Date('2026-12-31'),
    });
    mockWaveModel = {
      find: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({ exec: jest.fn().mockResolvedValue([]) }),
      }),
    };
    mockCpmService = {
      normalizeRelationship: jest.fn().mockReturnValue('FS'),
      calculateCriticalPath: jest.fn().mockReturnValue({
        criticalPath: [],
        alerts: [],
        diagnostics: {},
        packageCriticality: [],
        projectDuration: 2,
        tasksByImpact: [],
      }),
      getDependencies: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        GanttService,
        { provide: ProjectRepository, useValue: projects },
        { provide: TaskRepository, useValue: tasks },
        { provide: getModelToken(ProjectWave.name), useValue: mockWaveModel },
        { provide: CPMService, useValue: mockCpmService },
      ],
    }).compile();

    service = module.get<GanttService>(GanttService);
  });

  describe('getGanttData', () => {
    it('deve retornar os dados do gráfico Gantt com as tarefas do projeto', async () => {
      tasks.seed(
        { name: 'Tarefa 1', project: validProjectId, pertExpectedMinutes: 120 },
        { name: 'De outro projeto', project: new Types.ObjectId().toString() },
      );

      const result = await service.getGanttData(validProjectId);

      expect(result.projectId).toBe(validProjectId);
      expect(result.projectName).toBe('Projeto Teste');
      expect(result.projectDurationHours).toBe(2);
      expect(mockCpmService.calculateCriticalPath).toHaveBeenCalled();
      const analysed = mockCpmService.calculateCriticalPath.mock.calls[0][0] as unknown[];
      expect(analysed).toHaveLength(1);
    });

    it('deve rejeitar ID de projeto inválido', async () => {
      await expect(service.getGanttData('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('deve lançar NotFoundException se o projeto não for encontrado', async () => {
      await expect(service.getGanttData(new Types.ObjectId().toString())).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
