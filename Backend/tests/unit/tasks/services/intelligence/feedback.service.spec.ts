import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { FeedbackService } from '@src/tasks/services/intelligence/feedback.service';
import { CompletionFeedbackPayloadDto } from '@src/tasks/dto';
import { InMemoryTaskRepository } from '../../../helpers/repositories';

describe('FeedbackService', () => {
  let service: FeedbackService;
  let mockGeminiService: any;
  let tasks: InMemoryTaskRepository;
  let mockFeedbackModel: any;

  const validTaskId = new Types.ObjectId().toHexString();
  const validProjectId = new Types.ObjectId();

  beforeEach(() => {
    mockGeminiService = {
      getModelName: jest.fn().mockReturnValue('gemini-2.5-flash-lite'),
      generateCompletionFeedbackStructured: jest.fn().mockResolvedValue({
        celebration: 'Parabéns!',
        validation: 'Validado',
        question: 'Impedimentos?',
        suggestion: 'Melhorar',
      }),
      generateNextSteps: jest.fn().mockResolvedValue([{ title: 'Passo 1', description: 'Desc' }]),
    };

    tasks = new InMemoryTaskRepository();
    tasks.seed({
      id: validTaskId,
      name: 'Task Concluída',
      project: validProjectId,
      isConcluded: true,
      pomodorosDid: 2,
      checklist: [{ item: 'Step 1', completed: true }, 'Step 2'],
    });

    mockFeedbackModel = {
      create: jest.fn().mockResolvedValue({ _id: new Types.ObjectId() }),
      findOne: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue({
              feedback: '{"celebration":"Parabéns!"}',
              createdAt: new Date(),
            }),
          }),
        }),
      }),
    };

    service = new FeedbackService(mockGeminiService, tasks, mockFeedbackModel);
  });

  describe('generateCompletionFeedback', () => {
    it('should throw BadRequestException on invalid ObjectId', async () => {
      await expect(service.generateCompletionFeedback('invalid-id')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('should throw NotFoundException if task is missing', async () => {
      await expect(
        service.generateCompletionFeedback(new Types.ObjectId().toHexString()),
      ).rejects.toThrow(NotFoundException);
    });

    it('should throw BadRequestException if task is not concluded', async () => {
      tasks.seed({ id: validTaskId, isConcluded: false });
      await expect(service.generateCompletionFeedback(validTaskId)).rejects.toThrow(BadRequestException);
    });

    it('should generate structured feedback and persist it', async () => {
      const feedbackStr = await service.generateCompletionFeedback(validTaskId);
      expect(feedbackStr).toBeDefined();
      expect(mockFeedbackModel.create).toHaveBeenCalled();
    });

    it('should fill default fallbacks when AI response misses fields', async () => {
      mockGeminiService.generateCompletionFeedbackStructured.mockResolvedValueOnce({});
      const feedbackStr = await service.generateCompletionFeedback(validTaskId);
      const parsed = JSON.parse(feedbackStr);
      expect(parsed.celebration).toContain('Parabéns por concluir');
      expect(parsed.validation).toContain('Checklist:');
      expect(parsed.question).toContain('impedimento');
      expect(parsed.suggestion).toContain('Sugestão:');
    });

    it('should save user-provided payload directly', async () => {
      const payload: any = { celebration: 'User Feedback' };
      const res = await service.generateCompletionFeedback(validTaskId, payload);
      expect(res).toContain('User Feedback');
      expect(mockFeedbackModel.create).toHaveBeenCalled();
    });

    it('should return deterministic fallback and record error when AI generation fails', async () => {
      mockGeminiService.generateCompletionFeedbackStructured.mockRejectedValueOnce(new Error('AI fail'));
      const feedbackStr = await service.generateCompletionFeedback(validTaskId);
      const parsed = JSON.parse(feedbackStr);
      expect(parsed.celebration).toContain('Parabéns por concluir');
      expect(parsed.validation).toContain('Checklist:');
      expect(parsed.question).toContain('impedimento');
      expect(parsed.suggestion).toContain('Sugestão:');
      expect(mockFeedbackModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ error: 'AI fail' }),
      );
      expect(mockFeedbackModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ feedback: expect.stringContaining('Parabéns por concluir') }),
      );
    });

    it('should not treat an instantiated DTO with undefined properties as user feedback', async () => {
      const emptyDto = Object.assign(new CompletionFeedbackPayloadDto(), {
        celebration: undefined,
        validation: undefined,
        question: undefined,
      });
      const feedbackStr = await service.generateCompletionFeedback(validTaskId, emptyDto);
      expect(mockGeminiService.generateCompletionFeedbackStructured).toHaveBeenCalled();
      expect(feedbackStr).not.toBe('{}');
      expect(JSON.parse(feedbackStr).celebration).toBe('Parabéns!');
    });
  });

  describe('getCompletionFeedback & suggestNextSteps', () => {
    it('should throw BadRequestException on invalid ID in getCompletionFeedback', async () => {
      await expect(service.getCompletionFeedback('invalid-id')).rejects.toThrow(BadRequestException);
    });

    it('should return null if no feedback found', async () => {
      mockFeedbackModel.findOne.mockReturnValueOnce({
        sort: jest.fn().mockReturnValue({
          select: jest.fn().mockReturnValue({
            exec: jest.fn().mockResolvedValue(null),
          }),
        }),
      });
      const res = await service.getCompletionFeedback(validTaskId);
      expect(res).toBeNull();
    });

    it('should fetch completion feedback for valid task', async () => {
      const res = await service.getCompletionFeedback(validTaskId);
      expect(res).not.toBeNull();
      expect(res?.feedback).toContain('Parabéns!');
    });

    it('should throw BadRequestException on invalid task for suggestNextSteps', async () => {
      await expect(service.suggestNextSteps(null as any, 'fb')).rejects.toThrow(BadRequestException);
    });

    it('should suggest next steps using Gemini Service', async () => {
      const task: any = { _id: validTaskId, name: 'Task' };
      const steps = await service.suggestNextSteps(task, 'feedback');
      expect(steps.length).toBe(1);
      expect(steps[0].title).toBe('Passo 1');
    });
  });
});
