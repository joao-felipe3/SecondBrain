import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { PertDiagramService } from '@src/projects/services/visualization/pert-diagram.service';
import { CPMService } from '@src/tasks/services/dependencies/cpm.service';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { ProjectRepository } from '@src/projects/repositories/project.repository';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../../../helpers/repositories';

describe('PertDiagramService', () => {
  let service: PertDiagramService;
  let projects: InMemoryProjectRepository;
  let tasks: InMemoryTaskRepository;
  let mockCpmService: {
    normalizeRelationship: jest.Mock;
    calculateCriticalPath: jest.Mock;
    getDependencies: jest.Mock;
  };

  const validProjectId = new Types.ObjectId().toString();

  beforeEach(async () => {
    projects = new InMemoryProjectRepository();
    tasks = new InMemoryTaskRepository();
    projects.seed({ id: validProjectId, name: 'Projeto PERT' });
    mockCpmService = {
      normalizeRelationship: jest.fn().mockReturnValue('FS'),
      calculateCriticalPath: jest.fn().mockReturnValue({
        criticalPath: [],
        alerts: [],
        diagnostics: { impliedParallelism: 1 },
        packageCriticality: [],
        projectDuration: 1,
        tasksByImpact: [],
      }),
      getDependencies: jest.fn().mockResolvedValue([]),
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        PertDiagramService,
        { provide: ProjectRepository, useValue: projects },
        { provide: TaskRepository, useValue: tasks },
        { provide: CPMService, useValue: mockCpmService },
      ],
    }).compile();

    service = module.get<PertDiagramService>(PertDiagramService);
  });

  describe('getPertDiagramData', () => {
    it('deve retornar os dados do diagrama PERT com as tarefas do projeto', async () => {
      tasks.seed(
        { name: 'Task PERT 1', project: validProjectId, pertExpectedMinutes: 60 },
        { name: 'De outro projeto', project: new Types.ObjectId().toString() },
      );

      const result = await service.getPertDiagramData(validProjectId);

      expect(result.projectId).toBe(validProjectId);
      expect(result.projectName).toBe('Projeto PERT');
      expect(result.projectDurationHours).toBe(1);
      expect(result.statistics.totalTasks).toBe(1);
      expect(mockCpmService.calculateCriticalPath).toHaveBeenCalled();
    });

    it('deve rejeitar ID inválido', async () => {
      await expect(service.getPertDiagramData('id-invalido')).rejects.toThrow(BadRequestException);
    });

    it('deve lançar NotFoundException se o projeto não for encontrado', async () => {
      await expect(service.getPertDiagramData(new Types.ObjectId().toString())).rejects.toThrow(
        NotFoundException,
      );
    });
  });
});
