import type { WorkType } from '~/composables/utils/workType';

export interface ChecklistItem {
  item: string;
  completed: boolean;
  order: number;
}

export interface RecurringRule {
  frequency: string;
  interval: number;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  endDate?: Date | string;
  exceptions?: Array<Date | string | { date: Date | string; reason?: string }>;
}

/** Lembrete próprio do hábito; sem ele, valem as configurações gerais. */
export interface HabitReminder {
  enabled: boolean;
  hour?: number;
}

export interface Task {
  _id: string;
  id?: string;
  name: string;
  description?: string;
  definitionOfDone?: string;
  successCriteria?: string;
  checklist?: Array<string | ChecklistItem>;
  pomodorosDid?: number;
  pomodorosPlanned: number;
  pertOptimisticMinutes?: number;
  pertMostLikelyMinutes?: number;
  pertPessimisticMinutes?: number;
  pertExpectedMinutes?: number;
  pertVariance?: number;
  requirementIds?: string[];
  journeyItemIds?: string[];
  rtmRisk?: boolean;
  rtmRiskReason?: string;
  evmProgress?: number;
  evmPlannedValueMinutes?: number;
  evmEarnedValueMinutes?: number;
  evmSchedulePerformanceIndex?: number;
  evmAlert?: string;
  deadline: string | Date;
  /** Quantas vezes o prazo foi empurrado para frente (contado no servidor). */
  postponeCount?: number;
  priority?: number;
  difficult?: number;
  /** Quest (progresso, nível) ou Upkeep (manutenção). Tarefa antiga, sem o campo, é Quest. */
  kind?: 'quest' | 'upkeep';
  /** Pilar da Durabilidade que o Upkeep restaura (só vale em Upkeep). */
  pillar?: 'sleep' | 'food' | 'order';
  /** Tipo de trabalho só desta tarefa; sem ele, vale o do projeto. `null` desfaz a escolha. */
  workType?: WorkType | null;
  /** Kit opcional de equipamento para Quests profundas (Fase 9, item 16). */
  kit?: Array<{ label: string; ready: boolean }>;
  project?: string;
  parentTaskId?: string;
  parentWbsNodeId?: string;
  wbsPath?: string;
  generationBatchId?: string;
  milestoneId?: string;
  experience: number;
  isConcluded: boolean;
  late: boolean;
  prize: number;
  recurrency: string;
  notification: Date;
  microTaskType?: string;
  parentRecurringId?: string;
  isRecurringInstance?: boolean;
  recurringRule?: RecurringRule;
  recurringState?: 'pending' | 'completed' | 'skipped';
  habitReminder?: HabitReminder | null;
  /** Fora do jogo: guardada ou arquivada no "Encerrar o dia", ou de um hábito pausado. */
  shelf?: 'parked' | 'archived' | 'paused';
  cognitiveMode?: string;
  contextTag?: string;
  themeTag?: string[];
  createdAt?: Date;
  // Sprint 4: Kanban persistence
  status?: 'todo' | 'doing' | 'review' | 'done';
  statusUpdatedAt?: Date;
  kanbanOrder?: number;
}
