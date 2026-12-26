import { Test, TestingModule } from '@nestjs/testing';
import { Logger } from '@nestjs/common';
import { getModelToken } from '@nestjs/mongoose';
import { Types } from 'mongoose';
import { ProjectStatsService } from '@src/projects/services/execution/project-stats.service';
import { ProjectProgress } from '@src/projects/schemas/project-progress.schema';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { ProjectRepository } from '@src/projects/repositories/project.repository';
import { InMemoryProjectRepository, InMemoryTaskRepository } from '../../helpers/repositories';

describe('ProjectStatsService', () => {
  let service: ProjectStatsService;
  let projects: InMemoryProjectRepository;
  let tasks: InMemoryTaskRepository;
  let mockWbsModel: { find: jest.Mock };
  let mockProgressModel: { find: jest.Mock };

  const validProjectId = new Types.ObjectId().toString();
  const lean = (value: unknown) => ({ lean: jest.fn().mockResolvedValue(value) });

  beforeEach(async () => {
    projects = new InMemoryProjectRepository();
    tasks = new InMemoryTaskRepository();
    mockWbsModel = { find: jest.fn().mockReturnValue(lean([])) };
    mockProgressModel = { find: jest.fn().mockReturnValue(lean([])) };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ProjectStatsService,
        { provide: ProjectRepository, useValue: projects },
        { provide: TaskRepository, useValue: tasks },
        { provide: getModelToken('WBSNode'), useValue: mockWbsModel },
        { provide: getModelToken(ProjectProgress.name), useValue: mockProgressModel },
      ],
    }).compile();

    service = module.get<ProjectStatsService>(ProjectStatsService);
  });

  describe('recalculateProjectStats', () => {
    it('deve retornar null para ID de projeto inválido', async () => {
      const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
      expect(await service.recalculateProjectStats('invalid-id')).toBeNull();
      warn.mockRestore();
    });

    it('um recálculo por vez no mesmo projeto; os que chegam juntos dividem o próximo e veem o último estado', async () => {
      projects.seed({ id: validProjectId, totalHoursWorked: 0 });
      tasks.seed({ project: validProjectId, pomodorosPlanned: 4 });
      const find = jest.spyOn(projects, 'findById');

      const results = await Promise.all([
        service.incrementHoursWorked(validProjectId, 0.5),
        service.incrementHoursWorked(validProjectId, 0.5),
        service.incrementHoursWorked(validProjectId, 0.5),
        service.incrementHoursWorked(validProjectId, 0.5),
      ]);

      // 2h de 2h planejadas: a última gravação é a do estado final
      expect(projects.get(validProjectId)).toMatchObject({
        totalHoursWorked: 2,
        progressPercentage: 100,
      });
      expect(results.at(-1)?.progressPercentage).toBe(100);
      // o primeiro roda e os outros três dividem o seguinte
      expect(find).toHaveBeenCalledTimes(2);
      // a fila se esvazia: um novo pedido roda de novo
      await service.recalculateProjectStats(validProjectId);
      expect(find).toHaveBeenCalledTimes(3);
    });

    it('um recálculo que falha não trava os seguintes', async () => {
      projects.seed({ id: validProjectId, totalHoursWorked: 1 });
      jest.spyOn(projects, 'findById').mockRejectedValueOnce(new Error('caiu'));

      const [first, second] = await Promise.allSettled([
        service.recalculateProjectStats(validProjectId),
        service.recalculateProjectStats(validProjectId),
      ]);

      expect(first.status).toBe('rejected');
      expect(second).toMatchObject({ status: 'fulfilled' });
    });

    it('deve retornar null se projeto não for encontrado', async () => {
      expect(await service.recalculateProjectStats(validProjectId)).toBeNull();
    });

    it('recalcula horas e progresso a partir das tarefas do projeto e grava', async () => {
      projects.seed({ id: validProjectId, totalHoursWorked: 1.5 });
      tasks.seed(
        { project: validProjectId, pomodorosPlanned: 4, experience: 20, prize: 10 },
        { project: validProjectId, pomodorosPlanned: 2, experience: 10, prize: 5 },
        { project: new Types.ObjectId().toString(), pomodorosPlanned: 40 },
      );

      const result = await service.recalculateProjectStats(validProjectId);

      expect(result?.plannedHours).toBe(3); // (4 + 2) * 0.5 = 3h
      expect(result?.progressPercentage).toBe(50); // 1.5h / 3h * 100 = 50%
      expect(projects.get(validProjectId)).toMatchObject({ plannedHours: 3, progressPercentage: 50 });
      // experience e prize das tarefas não viram recompensa do projeto (P-06)
      expect(result).not.toHaveProperty('experience');
      expect(result).not.toHaveProperty('reward');
    });

    it('deve definir progressPercentage como 0 quando plannedHours for 0', async () => {
      projects.seed({ id: validProjectId, totalHoursWorked: 0 });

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
      tasks.seed(
        { project: validProjectId, parentWbsNodeId: 'p1', pomodorosPlanned: 4, isConcluded: true },
        { project: validProjectId, parentWbsNodeId: 'p1', pomodorosPlanned: 2, isConcluded: false },
      );
    });

    it('mede o progresso contra o projeto inteiro, não contra as tarefas existentes', async () => {
      projects.seed({ id: validProjectId, totalHoursWorked: 2 });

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
      projects.seed({ id: validProjectId });

      const result = await service.recalculateProjectStats(validProjectId);

      expect(result?.progressPercentage).toBe(5); // 2h de tarefa + 3h de fala
    });

    it('somar horas recalcula o progresso e nunca fica negativo', async () => {
      projects.seed({ id: validProjectId, totalHoursWorked: 1 });

      const result = await service.incrementHoursWorked(validProjectId, -5);

      expect(result.totalHoursWorked).toBe(0);
      expect(result.plannedHours).toBe(100);
      expect(projects.get(validProjectId)?.totalHoursWorked).toBe(0);
    });
  });
});
