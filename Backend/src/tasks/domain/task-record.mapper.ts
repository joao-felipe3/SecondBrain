import { workTypeOf } from '../../shared/domain/work-type';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import {
  compact,
  dateOf,
  idOf,
  numberOf,
  textListOf,
  textOf,
  toPlain,
} from '../../shared/persistence/plain';
import {
  RecurringState,
  TaskChecklistEntry,
  TaskClassificationContext,
  TaskCoreContext,
  TaskDraft,
  TaskPatch,
  TaskPlanningContext,
  TaskRecord,
  TaskRecurrenceRule,
  TaskRepeat,
  TaskStatus,
  TaskTraceabilityContext,
  DEFAULT_UPKEEP_PILLAR,
  HabitReminder,
  REPEAT_MODES,
  SERIES_STATUSES,
  SeriesStatus,
  TASK_PILLARS,
  TASK_SHELVES,
  type TaskPillar,
  type TaskReminder,
  type TaskShelf,
  type TaskWaiting,
} from './task.types';

const STATUSES: readonly TaskStatus[] = ['todo', 'doing', 'review', 'done'];
const RECURRING_STATES: readonly RecurringState[] = ['pending', 'completed', 'skipped'];

const CORE_FIELDS = [
  'userId',
  'name',
  'description',
  'definitionOfDone',
  'successCriteria',
  'checklist',
  'deadline',
  'repeat',
  'notification',
  'reminder',
  'priority',
  'difficult',
  'status',
  'statusUpdatedAt',
  'kanbanOrder',
  'isConcluded',
  'late',
  'postponeCount',
  'project',
  'parentTaskId',
  'recurrency',
  'parentRecurringId',
  'isRecurringInstance',
  'recurringState',
  'recurringRule',
  'recurringDate',
  'recurringMissedBefore',
  'goalLeft',
  'seriesStatus',
  'habitReminder',
  'createdAt',
] as const;

const PLANNING_FIELDS = [
  'pomodorosPlanned',
  'pomodorosDid',
  'pertOptimisticMinutes',
  'pertMostLikelyMinutes',
  'pertPessimisticMinutes',
  'pertExpectedMinutes',
  'pertVariance',
  'parentWbsNodeId',
  'wbsPath',
  'waveId',
  'waveSliceId',
  'generationBatchId',
  'milestoneId',
  'prevention',
  'evmProgress',
  'evmPlannedValueMinutes',
  'evmEarnedValueMinutes',
  'evmSchedulePerformanceIndex',
  'evmAlert',
  'microTaskType',
  'cognitiveMode',
  'contextTag',
  'themeTag',
  'kit',
] as const;

const CLASSIFICATION_FIELDS = [
  'kind',
  'pillar',
  'workType',
  'areaId',
  'anchorBlockId',
  'anchorDay',
  'shelf',
  'shelvedDay',
  'waiting',
] as const;

const TRACEABILITY_FIELDS = ['requirementIds', 'journeyItemIds', 'rtmRisk', 'rtmRiskReason'] as const;

/** Todos os campos que o repositório lê e grava. `experience` e `prize` ficam de fora (P-06). */
export const TASK_FIELDS: readonly string[] = [
  ...CORE_FIELDS,
  ...PLANNING_FIELDS,
  ...CLASSIFICATION_FIELDS,
  ...TRACEABILITY_FIELDS,
];
const WRITABLE = new Set<string>(TASK_FIELDS);

type Raw = Record<string, unknown>;

function checklistOf(value: unknown): Array<string | TaskChecklistEntry> | undefined {
  if (!Array.isArray(value)) return undefined;
  return value.map((entry) => {
    if (typeof entry === 'string') return entry;
    const e = (entry ?? {}) as Raw;
    const completed = Boolean(e.completed);
    return compact({
      item: textOf(e.item) ?? '',
      completed,
      order: Number(e.order) || 0,
      completedAt: completed ? dateOf(e.completedAt) : undefined,
    });
  });
}

function recurrenceRuleOf(value: unknown): TaskRecurrenceRule | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const rule = value as Raw;
  if (!rule.frequency) return undefined;
  const exceptions = Array.isArray(rule.exceptions)
    ? rule.exceptions.map((ex) => {
        if (ex instanceof Date || typeof ex === 'string') return dateOf(ex) as Date;
        const e = ex as Raw;
        return compact({ date: dateOf(e.date) as Date, reason: textOf(e.reason) });
      })
    : undefined;
  return compact({
    frequency: textOf(rule.frequency) as string,
    interval: Number(rule.interval) || 1,
    daysOfWeek: Array.isArray(rule.daysOfWeek) ? rule.daysOfWeek.map(Number) : undefined,
    dayOfMonth: numberOf(rule.dayOfMonth),
    timesPerWeek: numberOf(rule.timesPerWeek),
    goalSince: dateOf(rule.goalSince),
    endDate: dateOf(rule.endDate),
    exceptions,
  });
}

function repeatOf(value: unknown): TaskRepeat | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const repeat = value as Raw;
  const mode = REPEAT_MODES.find((known) => known === repeat.mode);
  if (!mode) return undefined;
  return compact({
    mode,
    days: numberOf(repeat.days),
    date: dateOf(repeat.date),
    leapDay: repeat.leapDay === true ? true : undefined,
    previousId: idOf(repeat.previousId),
  });
}

function habitReminderOf(value: unknown): HabitReminder | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const reminder = value as Raw;
  if (typeof reminder.enabled !== 'boolean') return undefined;
  return compact({
    enabled: reminder.enabled,
    hour: numberOf(reminder.hour),
    minute: numberOf(reminder.minute),
  });
}

function reminderOf(value: unknown): TaskReminder | undefined {
  const reminder = (value ?? {}) as Raw;
  const at = dateOf(reminder.at);
  if (!at) return undefined;
  return compact({
    at,
    chosenAt: dateOf(reminder.chosenAt),
    firedAt: dateOf(reminder.firedAt),
    sent: reminder.sent === true || undefined,
  });
}

/** Lê o contexto principal. Documento antigo sem um campo recebe o mesmo padrão que o schema daria. */
export function toTaskCore(raw: Raw): TaskCoreContext {
  const id = idOf(raw._id) ?? idOf(raw.id) ?? '';
  const status = STATUSES.includes(raw.status as TaskStatus) ? (raw.status as TaskStatus) : 'todo';
  const recurringState = RECURRING_STATES.includes(raw.recurringState as RecurringState)
    ? (raw.recurringState as RecurringState)
    : 'pending';
  return compact({
    id,
    _id: id,
    userId: textOf(raw.userId) || DEFAULT_USER_ID,
    name: textOf(raw.name) ?? '',
    description: textOf(raw.description),
    definitionOfDone: textOf(raw.definitionOfDone),
    successCriteria: textOf(raw.successCriteria),
    checklist: checklistOf(raw.checklist),
    deadline: dateOf(raw.deadline),
    repeat: repeatOf(raw.repeat),
    notification: dateOf(raw.notification),
    reminder: reminderOf(raw.reminder),
    priority: numberOf(raw.priority),
    difficult: numberOf(raw.difficult),
    status,
    statusUpdatedAt: dateOf(raw.statusUpdatedAt),
    kanbanOrder: numberOf(raw.kanbanOrder) ?? 0,
    isConcluded: Boolean(raw.isConcluded),
    late: Boolean(raw.late),
    postponeCount: numberOf(raw.postponeCount) ?? 0,
    project: idOf(raw.project),
    parentTaskId: idOf(raw.parentTaskId),
    recurrency: textOf(raw.recurrency) || 'no-recurrence',
    parentRecurringId: idOf(raw.parentRecurringId),
    isRecurringInstance: Boolean(raw.isRecurringInstance),
    recurringState,
    recurringRule: recurrenceRuleOf(raw.recurringRule),
    recurringDate: dateOf(raw.recurringDate),
    recurringMissedBefore: numberOf(raw.recurringMissedBefore) || undefined,
    goalLeft: numberOf(raw.goalLeft) || undefined,
    seriesStatus: SERIES_STATUSES.includes(raw.seriesStatus as SeriesStatus)
      ? (raw.seriesStatus as SeriesStatus)
      : undefined,
    habitReminder: habitReminderOf(raw.habitReminder),
    createdAt: dateOf(raw.createdAt),
  });
}

function kitOf(raw: Raw) {
  if (raw.kind === 'upkeep' || !Array.isArray(raw.kit)) return undefined;
  const items = raw.kit
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const label = typeof obj.label === 'string' ? obj.label.trim().slice(0, 60) : '';
      if (!label) return null;
      return { label, ready: Boolean(obj.ready) };
    })
    .filter((item): item is { label: string; ready: boolean } => Boolean(item))
    .slice(0, 12);
  return items.length ? items : undefined;
}

export function toTaskPlanning(raw: Raw): TaskPlanningContext {
  return compact({
    pomodorosPlanned: numberOf(raw.pomodorosPlanned) ?? 0,
    pomodorosDid: numberOf(raw.pomodorosDid) ?? 0,
    pertOptimisticMinutes: numberOf(raw.pertOptimisticMinutes),
    pertMostLikelyMinutes: numberOf(raw.pertMostLikelyMinutes),
    pertPessimisticMinutes: numberOf(raw.pertPessimisticMinutes),
    pertExpectedMinutes: numberOf(raw.pertExpectedMinutes),
    pertVariance: numberOf(raw.pertVariance),
    parentWbsNodeId: idOf(raw.parentWbsNodeId),
    wbsPath: textOf(raw.wbsPath),
    waveId: idOf(raw.waveId),
    waveSliceId: idOf(raw.waveSliceId),
    generationBatchId: textOf(raw.generationBatchId),
    milestoneId: idOf(raw.milestoneId),
    prevention: raw.prevention === true ? true : undefined,
    evmProgress: numberOf(raw.evmProgress),
    evmPlannedValueMinutes: numberOf(raw.evmPlannedValueMinutes),
    evmEarnedValueMinutes: numberOf(raw.evmEarnedValueMinutes),
    evmSchedulePerformanceIndex: numberOf(raw.evmSchedulePerformanceIndex),
    evmAlert: textOf(raw.evmAlert),
    microTaskType: textOf(raw.microTaskType),
    cognitiveMode: textOf(raw.cognitiveMode),
    contextTag: textOf(raw.contextTag),
    themeTag: textListOf(raw.themeTag),
    kit: kitOf(raw),
  });
}

function waitingOf(value: unknown): TaskWaiting | undefined {
  const { for: who, since, followUpOn } = (value ?? {}) as Raw;
  const [name, start] = [textOf(who), textOf(since)];
  return name && start
    ? compact({ for: name, since: start, followUpOn: textOf(followUpOn) || undefined })
    : undefined;
}

/** Tarefa sem o campo é Quest. O pilar só vale em Upkeep; Upkeep sem pilar válido fica com a Ordem. */
export function toTaskClassification(raw: Raw): TaskClassificationContext {
  const anchorBlockId = textOf(raw.anchorBlockId);
  const anchorDay = textOf(raw.anchorDay);
  const shelvedDay = textOf(raw.shelvedDay);
  const waiting = raw.shelf === 'waiting' ? waitingOf(raw.waiting) : undefined;
  const workType = workTypeOf(raw.workType);
  const areaId = textOf(raw.areaId);
  const extras = {
    ...(workType ? { workType } : {}),
    ...(areaId ? { areaId } : {}),
    ...(anchorBlockId && anchorDay ? { anchorBlockId, anchorDay } : {}),
    ...(TASK_SHELVES.includes(raw.shelf as TaskShelf)
      ? { shelf: raw.shelf as TaskShelf, ...(shelvedDay ? { shelvedDay } : {}) }
      : {}),
    ...(waiting ? { waiting } : {}),
  };
  if (raw.kind !== 'upkeep') return { kind: 'quest', ...extras };
  const pillar = TASK_PILLARS.includes(raw.pillar as TaskPillar)
    ? (raw.pillar as TaskPillar)
    : DEFAULT_UPKEEP_PILLAR;
  return { kind: 'upkeep', pillar, ...extras };
}

export function toTaskTraceability(raw: Raw): TaskTraceabilityContext {
  return compact({
    requirementIds: textListOf(raw.requirementIds),
    journeyItemIds: textListOf(raw.journeyItemIds),
    rtmRisk: typeof raw.rtmRisk === 'boolean' ? raw.rtmRisk : undefined,
    rtmRiskReason: textOf(raw.rtmRiskReason),
  });
}

/**
 * Documento (hidratado ou `lean()`) → `TaskRecord`. Estrito: só os campos dos contextos saem; `__v`, `experience`,
 * `prize` e qualquer campo desconhecido ficam para trás.
 */
export function toTaskRecord(source: unknown): TaskRecord {
  if (!source || typeof source !== 'object') {
    throw new Error('toTaskRecord: documento vazio');
  }
  const raw = toPlain(source) as Raw;
  return {
    ...toTaskCore(raw),
    ...toTaskPlanning(raw),
    ...toTaskClassification(raw),
    ...toTaskTraceability(raw),
  };
}

/** Só os campos graváveis, sem `undefined`. Serve para criar (`TaskDraft`) e para `$set`. */
function writableOf(input: object): Raw {
  return Object.fromEntries(
    Object.entries(input).filter(([key, value]) => WRITABLE.has(key) && value !== undefined),
  );
}

/**
 * Dados de criação para o Mongoose. Campos fora dos contextos são descartados. `deadline: null` cria sem prazo; quem
 * não diz nada (a IA esquece) recebe a data de hoje.
 */
export function toTaskInsert(draft: TaskDraft): Raw {
  const input = { deadline: new Date(), ...writableOf(draft) };
  return Object.fromEntries(Object.entries(input).filter(([, value]) => value !== null));
}

/** Mudança parcial → `{ $set, $unset }`. `null` apaga o campo; campos fora dos contextos são descartados. */
export function toTaskUpdate(patch: TaskPatch): { $set?: Raw; $unset?: Record<string, ''> } {
  const set: Raw = {};
  const unset: Record<string, ''> = {};
  for (const [key, value] of Object.entries(writableOf(patch))) {
    if (value === null) unset[key] = '';
    else set[key] = value;
  }
  return compact({
    $set: Object.keys(set).length ? set : undefined,
    $unset: Object.keys(unset).length ? unset : undefined,
  });
}
