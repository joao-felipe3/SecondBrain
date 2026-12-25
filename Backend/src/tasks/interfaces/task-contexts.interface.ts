import type { TaskReminder, TaskRepeat } from '../domain/task.types';

export interface TaskChecklistItem {
  item: string;
  completed: boolean;
  order: number;
  completedAt?: Date;
}

export interface TaskRecurringRule {
  frequency: string;
  interval: number;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  endDate?: Date;
  exceptions?: Array<Date | { date: Date; reason?: string }>;
}

export interface TaskOperationalInfo {
  name: string;
  description?: string;
  definitionOfDone?: string;
  deadline?: Date;
  priority?: number;
  difficult?: number;
  status?: 'todo' | 'doing' | 'review' | 'done';
  statusUpdatedAt?: Date;
  kanbanOrder?: number;
  isConcluded: boolean;
  late: boolean;
  microTaskType?: string;
  cognitiveMode?: string;
  contextTag?: string;
  themeTag?: string[];
  kit?: Array<{ label: string; ready: boolean }>;
  notification: Date;
  reminder?: TaskReminder;
  createdAt?: Date;
}

export interface TaskPertMetrics {
  pertOptimisticMinutes?: number;
  pertMostLikelyMinutes?: number;
  pertPessimisticMinutes?: number;
  pertExpectedMinutes?: number;
  pertVariance?: number;
}

export interface TaskEvmMetrics {
  evmProgress?: number;
  evmPlannedValueMinutes?: number;
  evmEarnedValueMinutes?: number;
  evmSchedulePerformanceIndex?: number;
  evmAlert?: string;
}

export interface TaskTraceability {
  project?: string;
  parentTaskId?: string;
  parentWbsNodeId?: string;
  wbsPath?: string;
  waveId?: string;
  waveSliceId?: string;
  generationBatchId?: string;
  milestoneId?: string;
  /** Ação de mitigação de um risco (butim de prevenção); só o servidor marca. */
  prevention?: boolean;
  requirementIds?: string[];
  journeyItemIds?: string[];
  rtmRisk?: boolean;
  rtmRiskReason?: string;
}

export interface TaskGamification {
  pomodorosPlanned: number;
  pomodorosDid?: number;
  experience: number;
  prize: number;
}

/** Quest ou Upkeep (Fase 9); tarefa antiga, sem o campo, é Quest. O pilar só existe em Upkeep. */
export interface TaskClassification {
  kind?: 'quest' | 'upkeep';
  pillar?: 'sleep' | 'food' | 'order';
  anchorBlockId?: string;
  anchorDay?: string;
  shelf?: 'parked' | 'archived' | 'paused' | 'waiting';
  shelvedDay?: string;
  waiting?: { for: string; since: string; followUpOn?: string };
}

export interface TaskRecurrence {
  repeat?: TaskRepeat;
  recurrency: string;
  parentRecurringId?: string;
  isRecurringInstance?: boolean;
  recurringState?: 'pending' | 'completed' | 'skipped';
  recurringRule?: TaskRecurringRule;
  recurringDate?: Date;
  recurringMissedBefore?: number;
  goalLeft?: number;
  seriesStatus?: 'active' | 'paused' | 'ended';
  habitReminder?: { enabled: boolean; hour?: number; minute?: number };
}

export interface TaskChecklistContext {
  checklist?: Array<string | TaskChecklistItem>;
}

export type TaskDomainEntity = TaskOperationalInfo &
  TaskPertMetrics &
  TaskEvmMetrics &
  TaskTraceability &
  TaskGamification &
  TaskClassification &
  TaskRecurrence &
  TaskChecklistContext & {
    _id?: unknown;
    id?: string;
  };

export type TaskGanttContext = Pick<
  TaskOperationalInfo,
  'name' | 'deadline' | 'createdAt' | 'status' | 'isConcluded' | 'priority'
> &
  TaskPertMetrics &
  TaskTraceability &
  Pick<TaskEvmMetrics, 'evmProgress'> &
  Pick<TaskGamification, 'pomodorosPlanned' | 'pomodorosDid'> & {
    _id?: unknown;
    id?: string;
  };

export type TaskPertContext = Pick<
  TaskOperationalInfo,
  'name' | 'deadline' | 'createdAt' | 'isConcluded' | 'priority'
> &
  TaskPertMetrics &
  TaskTraceability &
  Pick<TaskGamification, 'pomodorosPlanned'> &
  Pick<TaskEvmMetrics, 'evmProgress'> & {
    _id?: unknown;
    id?: string;
  };
