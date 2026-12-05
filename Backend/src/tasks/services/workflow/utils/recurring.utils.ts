import {
  RecurringRuleDto,
  RecurringTaskOccurrenceDto,
  CreateTaskDto,
} from '../../../dto/task/create-task.dto';
import { TaskDocument } from '../../../schemas/task.schema';

// ===========================================================================
// Re-export specific utils for backwards compatibility
// ===========================================================================
export * from './recurring-validation.utils';
export * from './recurring-calculation.utils';
export * from './recurring-exception.utils';

// ===========================================================================
// Date Helpers
// ===========================================================================

export function toDateKey(date: Date): string {
  const normalized = new Date(date);
  const year = normalized.getUTCFullYear();
  const month = String(normalized.getUTCMonth() + 1).padStart(2, '0');
  const day = String(normalized.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}

// ===========================================================================
// Task & Payload Normalization Utils
// ===========================================================================

export function normalizeChecklistFromTask(task: TaskDocument): CreateTaskDto['checklist'] {
  if (!Array.isArray(task.checklist)) return [];

  return task.checklist
    .map((entry, index): NonNullable<CreateTaskDto['checklist']>[number] | null => {
      if (typeof entry === 'string') {
        return { item: entry, completed: false, order: index };
      }

      const anyEntry = entry as unknown as Record<string, unknown>;
      const item = typeof anyEntry?.item === 'string' ? anyEntry.item.trim() : '';
      if (!item) return null;

      const orderVal =
        anyEntry?.order !== undefined && anyEntry?.order !== null && Number.isFinite(anyEntry.order)
          ? Number(anyEntry.order)
          : index;

      return {
        item,
        completed: false,
        order: orderVal,
      };
    })
    .filter((item): item is NonNullable<CreateTaskDto['checklist']>[number] => item !== null);
}

export function computeParentRecurringId(task: TaskDocument): string {
  return String(task.parentRecurringId || task._id);
}

/**
 * Campos da tarefa de origem como objeto simples, sem a identidade dela. Espalhar (`...`) um documento Mongoose não
 * copia os campos, que ficam em `_doc`: a ocorrência saía sem nome e a validação recusava (bug da linha de base da
 * Fase 7). E sem tirar `_id`, a nova ocorrência colidiria com a de origem.
 */
export function occurrenceSourceFields(task: TaskDocument): Record<string, unknown> {
  const withToObject = task as unknown as { toObject?: () => Record<string, unknown> };
  const plain: Record<string, unknown> =
    typeof withToObject.toObject === 'function'
      ? withToObject.toObject()
      : { ...(task as unknown as Record<string, unknown>) };
  delete plain._id;
  delete plain.id;
  delete plain.__v;
  delete plain.createdAt;
  delete plain.updatedAt;
  return plain;
}

export function assembleOccurrencePayload(params: {
  task: TaskDocument;
  nextDeadline: Date;
  recurringRule: RecurringRuleDto | undefined;
  normalizedChecklist: CreateTaskDto['checklist'];
  parentRecurringId: string;
}): RecurringTaskOccurrenceDto {
  const { task, nextDeadline, recurringRule, normalizedChecklist, parentRecurringId } = params;
  const payload: RecurringTaskOccurrenceDto = {
    ...(occurrenceSourceFields(task) as unknown as RecurringTaskOccurrenceDto),
    checklist: normalizedChecklist,
    deadline: nextDeadline,
    pomodorosDid: 0,
    isConcluded: false,
    late: false,
    notification: new Date(nextDeadline.getTime() - 60 * 60 * 1000),
    parentRecurringId,
    isRecurringInstance: true,
    recurringState: 'pending',
    recurringRule,
    status: 'todo',
    statusUpdatedAt: new Date(),
    kanbanOrder: 0,
  };

  return payload;
}
