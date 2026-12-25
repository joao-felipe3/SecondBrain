import type { TaskReminder } from '~/composables/utils/taskReminder';
import type { TaskWaiting } from '~/composables/utils/waiting';
import type { WorkType } from '~/composables/utils/workType';

export interface ChecklistItem {
  item: string;
  completed?: boolean;
  order?: number;
  /** Quando o passo foi marcado; os marcados antes de o servidor guardar a hora ficam sem. */
  completedAt?: string;
}

export interface RecurringRule {
  frequency: string;
  interval: number;
  daysOfWeek?: number[];
  dayOfMonth?: number;
  /** `weekly-goal`: quantas vezes por semana, em qualquer dia. */
  timesPerWeek?: number;
  /** `weekly-goal`: desde quando a meta vale (o servidor preenche). */
  goalSince?: Date | string;
  endDate?: Date | string;
  exceptions?: Array<Date | string | { date: Date | string; reason?: string }>;
}

/** Lembrete próprio do hábito; sem ele, valem as configurações gerais. */
export interface HabitReminder {
  enabled: boolean;
  hour?: number;
  minute?: number;
}

/** Repetição comum, sem sequência nem lembrete (o hábito tem a `recurringRule`). */
export interface TaskRepeat {
  mode: 'yearly' | 'after-done';
  /** Em quantos dias volta, no `after-done`. */
  days?: number;
  /** A data deste ano, no `yearly`. Só o servidor escreve, como a de baixo. */
  date?: string;
  /** A tarefa concluída que deu origem a esta. */
  previousId?: string;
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
  /** Ausente ou `null`: sem prazo. */
  deadline?: string | Date | null;
  repeat?: TaskRepeat | null;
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
  /** Área da vida só deste hábito; sem ela, vale a do projeto. `null` desfaz a escolha. */
  areaId?: string | null;
  /** Kit opcional de equipamento para Quests profundas (Fase 9, item 16). */
  kit?: Array<{ label: string; ready: boolean }>;
  project?: string;
  parentTaskId?: string;
  parentWbsNodeId?: string;
  wbsPath?: string;
  generationBatchId?: string;
  milestoneId?: string;
  waveId?: string;
  waveSliceId?: string;
  /** Ação de mitigação de um risco; só o servidor marca. */
  prevention?: boolean;
  experience: number;
  isConcluded: boolean;
  late: boolean;
  prize: number;
  recurrency: string;
  notification: Date;
  reminder?: TaskReminder | null;
  /** Só ao gravar: a nova data e hora do lembrete, ou `null` para tirar. */
  remindAt?: string | null;
  microTaskType?: string;
  parentRecurringId?: string;
  /** Meta semanal: aberta, o dia a partir do qual vale; feita, o dia em que foi feita. */
  recurringDate?: Date | string;
  /** Meta semanal: quantas vezes faltam na semana, contando esta. */
  goalLeft?: number;
  isRecurringInstance?: boolean;
  recurringRule?: RecurringRule;
  recurringState?: 'pending' | 'completed' | 'skipped';
  habitReminder?: HabitReminder | null;
  /** Fora do jogo: guardada ou arquivada no "Encerrar o dia", ou de um hábito pausado. */
  shelf?: 'parked' | 'archived' | 'paused' | 'waiting';
  /** De quem ou do quê depende (só com `shelf: 'waiting'`). */
  waiting?: TaskWaiting;
  cognitiveMode?: string;
  contextTag?: string;
  themeTag?: string[];
  createdAt?: Date | string;
  updatedAt?: Date | string;
  // Sprint 4: Kanban persistence
  status?: 'todo' | 'doing' | 'review' | 'done';
  statusUpdatedAt?: Date | string;
  kanbanOrder?: number;
}

/** Uma tarefa como as contas e as telas a leem: pode vir incompleta (rascunho, tarefa antiga, item do dia). */
export interface TaskLike extends Partial<Task> {
  /** Só no formulário do hábito: para onde vai a edição. */
  seriesScope?: 'one' | 'series';
  /** Só no rascunho que veio de um modelo. */
  target?: number;
  category?: string;
}

/** Para onde a linhagem da tarefa leva (objetivo, projeto, pacote WBS, tarefa-mãe). */
export interface LineageNavigation {
  level: 'objective' | 'project' | 'wbs' | 'parent' | 'current';
  targetTaskId: string;
  projectId?: string;
  wbsNodeId?: string;
}

/** Para quem aceita também a falta da tarefa. */
export type MaybeTask = TaskLike | null | undefined;
