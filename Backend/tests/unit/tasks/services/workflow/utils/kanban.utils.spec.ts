import {
  interpolateOrderAtIndex,
  calculateNextMaxOrder,
  resolveTargetOrder,
} from '@src/tasks/services/workflow/utils/kanban.utils';
import { InMemoryTaskRepository } from '../../../../helpers/repositories';

describe('kanban.utils', () => {
  describe('interpolateOrderAtIndex', () => {
    it('should handle empty array', () => {
      expect(interpolateOrderAtIndex([], 0)).toBe(1);
    });

    it('should return prepended order when index <= 0', () => {
      expect(interpolateOrderAtIndex([10, 20, 30], 0)).toBe(9);
    });

    it('should return appended order when index >= length', () => {
      expect(interpolateOrderAtIndex([10, 20, 30], 5)).toBe(31);
    });

    it('should interpolate mid-index order', () => {
      expect(interpolateOrderAtIndex([10, 20, 30], 1)).toBe(15);
    });
  });

  describe('calculateNextMaxOrder & resolveTargetOrder', () => {
    it('should calculate next max order', () => {
      expect(calculateNextMaxOrder(5)).toBe(6);
      expect(calculateNextMaxOrder(null)).toBe(1);
    });

    it('should resolve explicit toOrder if provided', async () => {
      const order = await resolveTargetOrder(new InMemoryTaskRepository(), 'p1', 'doing', {
        status: 'doing',
        toOrder: 42,
      });
      expect(order).toBe(42);
    });

    it('should resolve order via destination tasks when toIndex is provided', async () => {
      const tasks = new InMemoryTaskRepository();
      tasks.seed(
        { project: 'p1', status: 'todo', kanbanOrder: 20 },
        { project: 'p1', status: 'todo', kanbanOrder: 10 },
        { project: 'p1', status: 'doing', kanbanOrder: 99 },
      );

      const order = await resolveTargetOrder(tasks, 'p1', 'todo', {
        status: 'todo',
        toIndex: 1,
      });
      expect(order).toBe(15);
    });

    it('sem projeto, olha só as tarefas sem projeto', async () => {
      const tasks = new InMemoryTaskRepository();
      tasks.seed(
        { status: 'doing', kanbanOrder: 4 },
        { project: 'p1', status: 'doing', kanbanOrder: 50 },
      );

      const order = await resolveTargetOrder(tasks, undefined, 'doing', { status: 'doing' });

      expect(order).toBe(5);
    });

    it('coluna vazia começa em 1', async () => {
      const order = await resolveTargetOrder(new InMemoryTaskRepository(), undefined, 'doing', {
        status: 'doing',
      });
      expect(order).toBe(1);
    });
  });
});
