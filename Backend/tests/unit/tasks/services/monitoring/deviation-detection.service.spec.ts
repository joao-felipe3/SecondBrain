import { Test, TestingModule } from '@nestjs/testing';
import { NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TaskRepository } from '@src/tasks/repositories/task.repository';
import { InMemoryTaskRepository } from '../../../helpers/repositories';
import { DeviationDetectionService } from '../../../../../src/tasks/services/monitoring/deviation-detection.service';

describe('DeviationDetectionService', () => {
  let service: DeviationDetectionService;
  let tasks: InMemoryTaskRepository;

  const validTaskId = new Types.ObjectId().toString();

  beforeEach(async () => {
    tasks = new InMemoryTaskRepository();

    const module: TestingModule = await Test.createTestingModule({
      providers: [DeviationDetectionService, { provide: TaskRepository, useValue: tasks }],
    }).compile();

    service = module.get<DeviationDetectionService>(DeviationDetectionService);
  });

  describe('checkTimeDeviation', () => {
    it('deve lancar NotFoundException se tarefa nao existir', async () => {
      await expect(service.checkTimeDeviation(validTaskId)).rejects.toThrow(NotFoundException);
    });

    it('deve retornar isDeviated: false se tempo esperado PERT for 0', async () => {
      tasks.seed({ id: validTaskId, pertExpectedMinutes: 0 });

      const result = await service.checkTimeDeviation(validTaskId);
      expect(result.isDeviated).toBe(false);
    });

    it('deve retornar isDeviated: false se o desvio for inferior a 25%', async () => {
      // 60 min feitos contra 60 esperados
      tasks.seed({ id: validTaskId, pertExpectedMinutes: 60, pomodorosDid: 2 });

      const result = await service.checkTimeDeviation(validTaskId);
      expect(result.isDeviated).toBe(false);
    });

    it('deve retornar isDeviated: true com mensagem e recomendacao se o desvio for >= 25%', async () => {
      // 120 min feitos contra 60 esperados (100% acima)
      tasks.seed({ id: validTaskId, pertExpectedMinutes: 60, pomodorosDid: 4 });

      const result = await service.checkTimeDeviation(validTaskId);
      expect(result.isDeviated).toBe(true);
      expect(result.percentOver).toBe(100);
      expect(result.message).toContain('exceeded estimate');
    });
  });

  describe('generateDeviationAlert', () => {
    it('deve retornar null se nao houver desvio', async () => {
      tasks.seed({ id: validTaskId, pertExpectedMinutes: 60, pomodorosDid: 2 });

      expect(await service.generateDeviationAlert(validTaskId)).toBeNull();
    });

    it('deve retornar o resultado de desvio se houver desvio >= 25%', async () => {
      tasks.seed({ id: validTaskId, pertExpectedMinutes: 60, pomodorosDid: 4 });

      const alert = await service.generateDeviationAlert(validTaskId);
      expect(alert?.isDeviated).toBe(true);
    });
  });
});
