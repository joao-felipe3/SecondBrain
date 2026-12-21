import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { Types } from 'mongoose';
import { TaskRecord } from '../../domain/task.types';
import { TaskRepository } from '../../repositories/task.repository';
import { ChecklistOperationsService } from './checklist-operations.service';
import { TasksWriteService } from '../workflow/write.service';
import {
  TaskEnrichAiService,
  type TaskEnrichResult,
} from '../../../ai/services/tasks/task-enrich-ai.service';
import {
  TaskDraftAiService,
  type TaskDraftResult,
} from '../../../ai/services/tasks/task-draft-ai.service';
import { TaskAiChecklistDto, TaskAiDraftDto, TaskAiEnrichDto } from '../../dto/intelligence/task-ai.dto';

export type EffectiveTaskType = 'habit' | 'quick' | 'complex' | 'subtask';

/**
 * Unifica a leitura do legado `microTaskType` com o novo modelo ortogonal (`kind` + recorrência + esforço),
 * evitando que a UI precise expor um seletor técnico redundante.
 */
export function deriveEffectiveTaskType(
  task: Partial<
    Pick<
      TaskRecord,
      'microTaskType' | 'recurringRule' | 'parentRecurringId' | 'pomodorosPlanned' | 'difficult'
    >
  >,
): EffectiveTaskType {
  if (task.microTaskType === 'habit' || Boolean(task.parentRecurringId) || Boolean(task.recurringRule)) {
    return 'habit';
  }
  const legacy = String(task.microTaskType || '')
    .trim()
    .toLowerCase();
  if (legacy === 'quick' || legacy === 'complex' || legacy === 'subtask') {
    return legacy;
  }
  const pomodoros = Number(task.pomodorosPlanned ?? 0);
  const difficult = Number(task.difficult ?? 1);
  if (pomodoros > 0 && pomodoros <= 1 && difficult <= 1) {
    return 'quick';
  }
  if (pomodoros >= 4 || difficult >= 3) {
    return 'complex';
  }
  return 'subtask';
}

function extractChecklistTexts(checklist: TaskRecord['checklist']): string[] {
  if (!Array.isArray(checklist)) return [];
  return checklist
    .map((entry) => (typeof entry === 'string' ? entry.trim() : String(entry?.item ?? '').trim()))
    .filter(Boolean);
}

function mergeChecklistItems(
  existing: string[],
  generated: string[],
  mode: 'replace' | 'append',
): string[] {
  if (mode === 'replace') {
    return Array.from(new Set(generated.map((s) => s.trim()).filter(Boolean))).slice(0, 10);
  }
  const seen = new Set(existing.map((s) => s.trim().toLowerCase()));
  const merged = [...existing];
  for (const item of generated) {
    const clean = item.trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(clean);
    if (merged.length >= 10) break;
  }
  return merged;
}

@Injectable()
export class TaskAiAssistantService {
  constructor(
    private readonly tasks: TaskRepository,
    private readonly checklistOps: ChecklistOperationsService,
    private readonly write: TasksWriteService,
    private readonly taskEnrichAi: TaskEnrichAiService,
    private readonly taskDraftAi: TaskDraftAiService,
  ) {}

  async generateDraftFromTitle(dto: TaskAiDraftDto): Promise<TaskDraftResult> {
    const today = new Date();
    const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    return this.taskDraftAi.generateDraft({
      title: dto.title.trim(),
      project: dto.project?.trim() || undefined,
      existingDescription: dto.existingDescription?.trim() || undefined,
      todayIso,
      hint: dto.hint?.trim() || undefined,
    });
  }

  private async getTaskOrThrow(taskId: string): Promise<TaskRecord> {
    if (!taskId || !Types.ObjectId.isValid(taskId)) {
      throw new BadRequestException(`ID inválido: ${taskId}`);
    }
    const task = await this.tasks.findById(taskId);
    if (!task) {
      throw new NotFoundException(`Task with id ${taskId} not found`);
    }
    return task;
  }

  async generateChecklist(
    taskId: string,
    dto: TaskAiChecklistDto = {},
  ): Promise<{
    taskId: string;
    items: string[];
    mergedItems: string[];
    mode: 'replace' | 'append';
    effectiveType: EffectiveTaskType;
    applied: boolean;
    task?: TaskRecord;
  }> {
    const task = await this.getTaskOrThrow(taskId);
    const effectiveType = deriveEffectiveTaskType(task);
    const mode = dto.mode ?? 'append';
    const existing = extractChecklistTexts(task.checklist);

    const descriptionWithHint = [
      task.description?.trim(),
      dto.hint?.trim() ? `Contexto adicional: ${dto.hint.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    const generated = await this.checklistOps.generateChecklistWithHistory({
      taskName: task.name,
      description: descriptionWithHint || undefined,
      microTaskType: effectiveType,
      projectId: task.project,
    });

    const items = generated.map((item) => item.trim()).filter(Boolean);
    const mergedItems = mergeChecklistItems(existing, items, mode);

    if (dto.apply && mergedItems.length > 0) {
      const updated = await this.checklistOps.updateMicroTaskChecklist(taskId, mergedItems);
      return {
        taskId,
        items,
        mergedItems,
        mode,
        effectiveType,
        applied: true,
        task: updated,
      };
    }

    return {
      taskId,
      items,
      mergedItems,
      mode,
      effectiveType,
      applied: false,
    };
  }

  async enrichTask(
    taskId: string,
    dto: TaskAiEnrichDto = {},
  ): Promise<
    TaskEnrichResult & {
      taskId: string;
      effectiveType: EffectiveTaskType;
      applied: boolean;
      task?: TaskRecord;
    }
  > {
    const task = await this.getTaskOrThrow(taskId);
    const effectiveType = deriveEffectiveTaskType(task);
    const existingChecklist = extractChecklistTexts(task.checklist);

    const result = await this.taskEnrichAi.enrich({
      name: task.name,
      description: task.description,
      definitionOfDone: task.definitionOfDone,
      successCriteria: task.successCriteria,
      project: task.project,
      kind: task.kind === 'upkeep' ? 'upkeep' : 'quest',
      pillar: task.pillar,
      effectiveType,
      existingChecklist,
      hint: dto.hint?.trim() || undefined,
    });

    if (dto.apply) {
      const updated = await this.write.update(taskId, {
        description: result.description,
        successCriteria: result.successCriteria,
        definitionOfDone: result.definitionOfDone,
      });
      return {
        taskId,
        ...result,
        effectiveType,
        applied: true,
        task: updated ?? undefined,
      };
    }

    return {
      taskId,
      ...result,
      effectiveType,
      applied: false,
    };
  }
}
