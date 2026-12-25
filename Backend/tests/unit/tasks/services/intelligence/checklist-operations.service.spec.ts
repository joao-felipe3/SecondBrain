import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { ChecklistOperationsService } from '@src/tasks/services/intelligence/checklist-operations.service';
import { InMemoryTaskRepository } from '../../../helpers/repositories';

describe('ChecklistOperationsService', () => {
  let service: ChecklistOperationsService;
  let tasks: InMemoryTaskRepository;
  let mockChecklistService: any;
  let mockInputService: any;
  let mockGeminiService: any;

  const validTaskId = new Types.ObjectId().toHexString();

  beforeEach(() => {
    tasks = new InMemoryTaskRepository();
    tasks.seed({ id: validTaskId, name: 'Task 1', checklist: [{ item: 'Step 1', completed: false }] });

    mockChecklistService = {
      validateChecklistStructure: jest.fn().mockReturnValue({ isValid: true }),
      calculateCompletionPercentage: jest.fn().mockReturnValue(100),
      findSimilarTasksInProject: jest.fn().mockResolvedValue([{ name: 'Similar' }]),
      enrichHistoryContext: jest.fn().mockReturnValue('History Context'),
    };

    mockInputService = {
      normalizeChecklist: jest.fn((c) => c),
    };

    mockGeminiService = {
      generateChecklistForTask: jest.fn().mockResolvedValue(['Passo 1', 'Passo 2']),
      generateChecklistWithHistory: jest.fn().mockResolvedValue(['Passo H1', 'Passo H2']),
    };

    service = new ChecklistOperationsService(
      tasks,
      mockChecklistService,
      mockInputService,
      mockGeminiService,
    );
  });

  describe('Checklist operations & AI generation', () => {
    it('should validate checklist structure', () => {
      const res = service.validateChecklistStructure(['item 1']);
      expect(res.isValid).toBe(true);
    });

    it('should throw BadRequestException for invalid task ObjectId', async () => {
      await expect(service.updateMicroTaskChecklist('invalid-id', ['item 1'])).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException if task not found on update', async () => {
      await expect(
        service.updateMicroTaskChecklist(new Types.ObjectId().toHexString(), ['item 1']),
      ).rejects.toThrow(NotFoundException);
    });

    it('should update task checklist items', async () => {
      await service.updateMicroTaskChecklist(validTaskId, ['item 1']);
      expect(tasks.get(validTaskId)?.checklist).toEqual(['item 1']);
    });

    it('should update individual checklist item completed state', async () => {
      const res = await service.updateChecklistItem({
        taskId: validTaskId,
        itemIndex: '0',
        completed: true,
      });

      expect(res.completionPercentage).toBe(100);
      expect(tasks.get(validTaskId)?.checklist?.[0]).toMatchObject({ item: 'Step 1', completed: true });
    });

    it('guarda a hora ao marcar, não a troca se marcar de novo e a apaga ao desmarcar', async () => {
      const mark = async (completed: boolean) => {
        const task = await service.updateChecklistItem({
          taskId: validTaskId,
          itemIndex: '0',
          completed,
        });
        return (task.checklist?.[0] as { completedAt?: Date }).completedAt;
      };
      const first = await mark(true);
      expect(first).toBeInstanceOf(Date);
      expect(Math.abs(Date.now() - first!.getTime())).toBeLessThan(60_000);

      await new Promise((resolve) => setTimeout(resolve, 5));
      expect(await mark(true)).toEqual(first);
      expect(await mark(false)).toBeUndefined();
    });

    it('should throw BadRequestException if itemIndex is out of range', async () => {
      await expect(
        service.updateChecklistItem({
          taskId: validTaskId,
          itemIndex: '99',
          completed: true,
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('should get validation errors for incomplete task checklist', async () => {
      const res = await service.getValidationErrors(validTaskId);
      expect(res).toEqual({ valid: false, errors: [expect.stringContaining('0/1 (0%)')] });

      await tasks.update(validTaskId, { checklist: [{ item: 'Step 1', completed: true, order: 0 }] });
      expect(await service.getValidationErrors(validTaskId)).toEqual({ valid: true, errors: [] });

      const invalidRes = await service.getValidationErrors('invalid-id');
      expect(invalidRes.valid).toBe(false);
    });

    it('should generate checklist with AI and history', async () => {
      const simple = await service.generateChecklistForTask({ taskName: 'T1' });
      expect(simple.length).toBe(2);

      const history = await service.generateChecklistWithHistory({
        taskName: 'T1',
        projectId: new Types.ObjectId().toHexString(),
      });
      expect(history.length).toBe(2);
    });
  });
});
