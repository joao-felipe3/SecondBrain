import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { InMemoryTaskRepository } from '../../../helpers/repositories';
import { TasksHierarchyService } from '../../../../../src/tasks/services/dependencies/hierarchy.service';

describe('TasksHierarchyService', () => {
  let service: TasksHierarchyService;
  let tasks: InMemoryTaskRepository;

  const validTaskId = new Types.ObjectId().toString();
  const validParentId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();

    const module: TestingModule = await Test.createTestingModule({
      providers: [TasksHierarchyService, { provide: TaskRepository, useValue: tasks }],
    }).compile();

    service = module.get<TasksHierarchyService>(TasksHierarchyService);
  });

  describe('getTaskLineage', () => {
    it('deve rejeitar ID invalido', async () => {
      await expect(service.getTaskLineage('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('deve lancar NotFoundException se tarefa nao for encontrada', async () => {
      await expect(service.getTaskLineage(validTaskId)).rejects.toThrow(NotFoundException);
    });

    it('deve retornar ancestrais e filhos da tarefa', async () => {
      tasks.seed(
        { id: validParentId, name: 'Parent Task', status: 'doing' },
        { id: validTaskId, name: 'Current Task', parentTaskId: validParentId },
        { name: 'Child Task', status: 'todo', parentTaskId: validTaskId },
      );

      const lineage = await service.getTaskLineage(validTaskId);

      expect(lineage.ancestors.map((a) => a.name)).toEqual(['Parent Task']);
      expect(lineage.children.map((c) => c.name)).toEqual(['Child Task']);
    });
  });

  describe('getDescendants', () => {
    it('deve percorrer e retornar todos os descendentes', async () => {
      const [child] = tasks
        .seed(
          { id: validTaskId, name: 'Root Task' },
          {
            name: 'Child 1',
            parentTaskId: validTaskId,
            status: 'done',
            priority: 5,
            difficult: 8,
            isConcluded: true,
          },
        )
        .slice(1);
      tasks.seed({ name: 'Grandchild', parentTaskId: child.id });

      const descendants = await service.getDescendants(validTaskId);
      expect(descendants.map((d) => d.name)).toEqual(['Child 1', 'Grandchild']);
      // peso de valor = prioridade x 2 + dificuldade x 5, calculado na leitura (o campo `experience` virou legado)
      expect(descendants[0].experience).toBe(5 * 2 + 8 * 5);
    });
  });

  describe('calculateValueContribution', () => {
    it('deve calcular a porcentagem de contribuicao da subarvore', async () => {
      // prioridade 5 e dificuldade 8 pesam 50, como o `experience: 50` gravado antes do P-06
      tasks.seed({
        id: validTaskId,
        name: 'Subtree Task',
        priority: 5,
        difficult: 8,
        isConcluded: true,
      });

      const result = await service.calculateValueContribution(validTaskId);
      expect(result.contributionPercent).toBeDefined();
      expect(result.subtreeCompletedXP).toBe(50);
      expect(result.totalCompletedXP).toBe(50);
    });
  });
});
