import { CreateTaskDto } from '../../../dto/task/create-task.dto';
import { TaskPatch, TaskRecord } from '../../../domain/task.types';
import { TaskRepository } from '../../../repositories/task.repository';
import { normalizeChecklistFromTask } from './recurring.utils';

/**
 * A série de um hábito: um modelo (a tarefa-raiz, que não aparece no mural) e as ocorrências, que apontam para ele por
 * `parentRecurringId`. O modelo diz como nascem as próximas; editar uma ocorrência muda só ela.
 */

/** O que uma ocorrência herda do modelo e, portanto, o que "editar toda a série" altera. A regra é tratada à parte. */
export const SERIES_CONTENT_FIELDS = [
  'name',
  'description',
  'definitionOfDone',
  'successCriteria',
  'checklist',
  'pomodorosPlanned',
  'pertOptimisticMinutes',
  'pertMostLikelyMinutes',
  'pertPessimisticMinutes',
  'pertExpectedMinutes',
  'pertVariance',
  'priority',
  'difficult',
  'project',
  'parentWbsNodeId',
  'wbsPath',
  'waveId',
  'waveSliceId',
  'requirementIds',
  'journeyItemIds',
  'microTaskType',
  'cognitiveMode',
  'contextTag',
  'themeTag',
  'workType',
  'areaId',
  'habitReminder',
] as const;

export const isSeriesTemplate = (task: TaskRecord): boolean =>
  Boolean(task.recurringRule) && !task.isRecurringInstance && !task.parentRecurringId;

export const seriesIdOf = (task: TaskRecord): string =>
  String(task.parentRecurringId || task.id || task._id);

/** A data da regra para a ocorrência. Ocorrência antiga não a guardou: vale o prazo. */
export const scheduledDateOf = (task: TaskRecord): Date =>
  new Date(task.recurringDate ?? task.deadline ?? task.createdAt ?? new Date());

/** Conteúdo da série tirado de uma tarefa ou de um corpo de edição, com o checklist desmarcado. */
export function seriesContentOf(source: Partial<TaskRecord> | Partial<CreateTaskDto>): TaskPatch {
  const raw = source as Record<string, unknown>;
  const content: Record<string, unknown> = {};
  for (const field of SERIES_CONTENT_FIELDS) {
    if (raw[field] !== undefined) content[field] = raw[field];
  }
  if (Array.isArray(raw.checklist)) {
    content.checklist = normalizeChecklistFromTask(source as TaskRecord);
  }
  return content;
}

/**
 * Antes, cada ocorrência era copiada da anterior e o modelo ficava parado no tempo. Na primeira vez que se passa por
 * uma ocorrência antiga (sem `recurringDate`), o modelo recebe o conteúdo dela, para as próximas não voltarem atrás.
 */
export async function syncLegacyTemplate(
  tasks: TaskRepository,
  occurrence: TaskRecord,
  template: TaskRecord,
): Promise<TaskRecord> {
  if (occurrence.recurringDate) return template;
  const synced = await tasks.update(template.id, {
    ...seriesContentOf(occurrence),
    recurringRule: occurrence.recurringRule,
  });
  await tasks.update(occurrence.id, { recurringDate: scheduledDateOf(occurrence) });
  return synced ?? template;
}

/** Já se mexeu nesta ocorrência: encerrar o hábito não pode jogá-la fora. */
export function hasProgress(task: TaskRecord): boolean {
  const checked = (task.checklist ?? []).some((item) => typeof item !== 'string' && item.completed);
  return task.status !== 'todo' || (task.pomodorosDid ?? 0) > 0 || checked;
}
