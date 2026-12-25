import {
  RecurringRuleDto,
  RecurringTaskOccurrenceDto,
  CreateTaskDto,
} from '../../../dto/task/create-task.dto';
import { TaskRecord } from '../../../domain/task.types';
import { goalDeadline, goalOf, isWeeklyGoal } from './weekly-goal.utils';

// ===========================================================================
// Re-export specific utils for backwards compatibility
// ===========================================================================
export * from './recurring-validation.utils';
export * from './recurring-calculation.utils';
export * from './recurring-exception.utils';
export * from './recurring-dates.utils';
export * from './weekly-goal.utils';

// ===========================================================================
// Task & Payload Normalization Utils
// ===========================================================================

export function normalizeChecklistFromTask(task: TaskRecord): CreateTaskDto['checklist'] {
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

export function computeParentRecurringId(task: TaskRecord): string {
  return String(task.parentRecurringId || task._id);
}

/**
 * Campos da tarefa de origem como objeto simples, sem a identidade dela. Espalhar (`...`) um documento Mongoose não
 * copia os campos, que ficam em `_doc`: a ocorrência saía sem nome e a validação recusava (bug da linha de base da
 * Fase 7). E sem tirar `_id`, a nova ocorrência colidiria com a de origem.
 */
export function occurrenceSourceFields(task: TaskRecord): Record<string, unknown> {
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
  // situação da série, da estante e do dia: são da tarefa de origem, não da nova ocorrência
  for (const field of [
    'seriesStatus',
    'shelf',
    'shelvedDay',
    'waiting',
    'reminder',
    'anchorBlockId',
    'anchorDay',
    'postponeCount',
  ]) {
    delete plain[field];
  }
  return plain;
}

export function assembleOccurrencePayload(params: {
  task: TaskRecord;
  nextDeadline: Date;
  recurringRule: RecurringRuleDto | undefined;
  normalizedChecklist: CreateTaskDto['checklist'];
  parentRecurringId: string;
  missedBefore?: number;
  goalLeft?: number;
}): RecurringTaskOccurrenceDto {
  const { task, nextDeadline, recurringRule, normalizedChecklist, parentRecurringId } = params;
  const goal = isWeeklyGoal(recurringRule) ? recurringRule! : null;
  const deadline = goal ? goalDeadline(nextDeadline, goal) : nextDeadline;
  const payload: RecurringTaskOccurrenceDto = {
    ...(occurrenceSourceFields(task) as unknown as RecurringTaskOccurrenceDto),
    checklist: normalizedChecklist,
    deadline,
    pomodorosDid: 0,
    isConcluded: false,
    late: false,
    notification: new Date(deadline.getTime() - 60 * 60 * 1000),
    parentRecurringId,
    isRecurringInstance: true,
    recurringState: 'pending',
    recurringRule,
    recurringDate: nextDeadline,
    recurringMissedBefore: params.missedBefore || undefined,
    goalLeft: goal ? (params.goalLeft ?? goalOf(goal)) : undefined,
    status: 'todo',
    statusUpdatedAt: new Date(),
    kanbanOrder: 0,
  };

  return payload;
}
