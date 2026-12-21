import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import {
  TaskAiAssistantService,
  deriveEffectiveTaskType,
} from '../../../../../src/tasks/services/intelligence/task-ai-assistant.service';
import type { TaskRepository } from '../../../../../src/tasks/repositories/task.repository';
import type { ChecklistOperationsService } from '../../../../../src/tasks/services/intelligence/checklist-operations.service';
import type { TasksWriteService } from '../../../../../src/tasks/services/workflow/write.service';
import type { TaskEnrichAiService } from '../../../../../src/ai/services/tasks/task-enrich-ai.service';
import type { TaskDraftAiService } from '../../../../../src/ai/services/tasks/task-draft-ai.service';

describe('deriveEffectiveTaskType', () => {
  it('returns habit when task is recurring or marked as habit', () => {
    expect(deriveEffectiveTaskType({ microTaskType: 'habit' })).toBe('habit');
    expect(deriveEffectiveTaskType({ parentRecurringId: 'rec-1' })).toBe('habit');
    expect(deriveEffectiveTaskType({ recurringRule: { frequency: 'daily', interval: 1 } })).toBe(
      'habit',
    );
  });

  it('preserves explicit legacy values when not a habit', () => {
    expect(deriveEffectiveTaskType({ microTaskType: 'quick' })).toBe('quick');
    expect(deriveEffectiveTaskType({ microTaskType: 'complex' })).toBe('complex');
    expect(deriveEffectiveTaskType({ microTaskType: 'subtask' })).toBe('subtask');
  });

  it('derives granularity from pomodoros and difficulty when microTaskType is absent', () => {
    expect(deriveEffectiveTaskType({ pomodorosPlanned: 1, difficult: 1 })).toBe('quick');
    expect(deriveEffectiveTaskType({ pomodorosPlanned: 4, difficult: 1 })).toBe('complex');
    expect(deriveEffectiveTaskType({ pomodorosPlanned: 2, difficult: 3 })).toBe('complex');
    expect(deriveEffectiveTaskType({ pomodorosPlanned: 2, difficult: 2 })).toBe('subtask');
  });
});

describe('TaskAiAssistantService', () => {
  const validId = new Types.ObjectId().toString();

  function makeDeps(task: Record<string, unknown> | null) {
    const tasks = {
      findById: jest.fn().mockResolvedValue(task),
    } as unknown as TaskRepository;
    const checklistOps = {
      generateChecklistWithHistory: jest.fn().mockResolvedValue(['Passo 1', 'Passo 2', 'Passo 3']),
      updateMicroTaskChecklist: jest.fn().mockResolvedValue({ ...task, checklist: [] }),
    } as unknown as ChecklistOperationsService;
    const write = {
      update: jest.fn().mockResolvedValue({ ...task, description: 'Nova' }),
    } as unknown as TasksWriteService;
    const taskEnrichAi = {
      enrich: jest.fn().mockResolvedValue({
        description: 'Nova descrição',
        successCriteria: 'Critério claro',
        definitionOfDone: 'Entrega pronta',
        steps: ['Abrir', 'Executar', 'Revisar'],
        source: 'ai',
      }),
    } as unknown as TaskEnrichAiService;
    const taskDraftAi = {
      generateDraft: jest.fn().mockResolvedValue({
        description: 'Descrição gerada',
        successCriteria: 'Critério gerado',
        definitionOfDone: 'Pronto quando concluído',
        deadline: '2026-12-21',
        difficult: 1,
        priority: 2,
        kind: 'upkeep',
        pillar: 'order',
        isHabit: true,
        frequency: 'daily',
        checklist: ['Passo 1', 'Passo 2', 'Passo 3'],
        pertOptimisticMinutes: 15,
        pertMostLikelyMinutes: 25,
        pertPessimisticMinutes: 40,
        pertExpectedMinutes: 26,
        pomodorosPlanned: 2,
        source: 'ai',
      }),
    } as unknown as TaskDraftAiService;
    return {
      service: new TaskAiAssistantService(tasks, checklistOps, write, taskEnrichAi, taskDraftAi),
      tasks,
      checklistOps,
      write,
      taskEnrichAi,
      taskDraftAi,
    };
  }

  it('rejects invalid id and missing task', async () => {
    const { service } = makeDeps(null);
    await expect(service.generateChecklist('invalid-id', {})).rejects.toThrow(BadRequestException);
    await expect(service.enrichTask(validId, {})).rejects.toThrow(NotFoundException);
  });

  it('appends and deduplicates checklist items without mutating when apply is false', async () => {
    const { service, checklistOps } = makeDeps({
      id: validId,
      name: 'Preparar apresentação',
      project: 'proj-1',
      pomodorosPlanned: 2,
      difficult: 2,
      checklist: [{ item: 'Passo 1', completed: false, order: 0 }],
    });

    const result = await service.generateChecklist(validId, { mode: 'append', apply: false });

    expect(result.effectiveType).toBe('subtask');
    expect(result.mergedItems).toEqual(['Passo 1', 'Passo 2', 'Passo 3']);
    expect(result.applied).toBe(false);
    expect(checklistOps.updateMicroTaskChecklist).not.toHaveBeenCalled();
  });

  it('persists checklist when apply is true', async () => {
    const { service, checklistOps } = makeDeps({
      id: validId,
      name: 'Arrumar mesa',
      pomodorosPlanned: 1,
      difficult: 1,
      checklist: [],
    });

    const result = await service.generateChecklist(validId, { mode: 'replace', apply: true });

    expect(result.effectiveType).toBe('quick');
    expect(result.applied).toBe(true);
    expect(checklistOps.updateMicroTaskChecklist).toHaveBeenCalledWith(validId, [
      'Passo 1',
      'Passo 2',
      'Passo 3',
    ]);
  });

  it('enriches task and applies updates when apply is true', async () => {
    const { service, write, taskEnrichAi } = makeDeps({
      id: validId,
      name: 'Planejar sprint',
      kind: 'quest',
      pomodorosPlanned: 4,
      difficult: 3,
      checklist: [],
    });

    const result = await service.enrichTask(validId, { hint: 'foco em metas', apply: true });

    expect(taskEnrichAi.enrich).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Planejar sprint',
        kind: 'quest',
        effectiveType: 'complex',
        hint: 'foco em metas',
      }),
    );
    expect(write.update).toHaveBeenCalledWith(validId, {
      description: 'Nova descrição',
      successCriteria: 'Critério claro',
      definitionOfDone: 'Entrega pronta',
    });
    expect(result.applied).toBe(true);
  });

  it('generates a full task draft from title', async () => {
    const { service, taskDraftAi } = makeDeps(null);
    const result = await service.generateDraftFromTitle({
      title: 'Lavar louça',
      project: 'Cotidiano',
    });

    expect(taskDraftAi.generateDraft).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Lavar louça', project: 'Cotidiano' }),
    );
    expect(result.kind).toBe('upkeep');
    expect(result.isHabit).toBe(true);
    expect(result.pomodorosPlanned).toBe(2);
  });
});
