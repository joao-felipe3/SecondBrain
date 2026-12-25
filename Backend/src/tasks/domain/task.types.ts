/**
 * Tipos de domínio da tarefa, separados por contexto (Fase 7, itens 4 e 5; mapa em `Project/ARCHITECTURE.md`).
 *
 * A coleção `tasks` continua uma só (P-02): a separação é no código. Cada serviço lê o contexto de que precisa, e
 * o repositório devolve o `TaskRecord`, que junta os contextos num objeto puro, sem Mongoose.
 *
 * `experience` e `prize` não fazem parte de nenhum contexto: a recompensa sai só do jogo (P-06). Os campos ficam no
 * banco, como legado, e o repositório não os lê nem grava.
 */

import type { WorkType } from '../../shared/domain/work-type';

export type TaskStatus = 'todo' | 'doing' | 'review' | 'done';
export type RecurringState = 'pending' | 'completed' | 'skipped';
/** Situação da série de um hábito, guardada no modelo dela. Sem o campo, a série está ativa. */
export type SeriesStatus = 'active' | 'paused' | 'ended';
export const SERIES_STATUSES: readonly SeriesStatus[] = ['active', 'paused', 'ended'];

export interface TaskChecklistEntry {
  item: string;
  completed: boolean;
  order: number;
  /** Quando foi marcado. Some ao desmarcar; passo marcado antes de o campo existir fica sem. */
  completedAt?: Date;
}

export interface TaskRecurrenceRule {
  frequency: string;
  interval: number;
  daysOfWeek?: number[];
  /** Mensal: o dia em que a série cai, mesmo depois de um mês mais curto. */
  dayOfMonth?: number;
  /** `weekly-goal`: quantas vezes por semana, em qualquer dia. */
  timesPerWeek?: number;
  /** `weekly-goal`: desde quando a meta vale. Uma semana que começou pela metade não conta como falha. */
  goalSince?: Date;
  endDate?: Date;
  exceptions?: Array<Date | { date: Date; reason?: string }>;
}

/** Repetição comum, sem sequência nem lembrete: todo ano, ou alguns dias depois de concluir. */
export const REPEAT_MODES = ['yearly', 'after-done'] as const;
export interface TaskRepeat {
  mode: (typeof REPEAT_MODES)[number];
  /** `after-done`: em quantos dias a tarefa volta. */
  days?: number;
  /** `yearly`: a data deste ano. O prazo pode ser adiado sem mudar a dos próximos. */
  date?: Date;
  /** `yearly` de 29 de fevereiro: volta ao dia 29 nos anos que o têm. */
  leapDay?: boolean;
  /** A tarefa concluída que deu origem a esta. */
  previousId?: string;
}

/** Lembrete próprio do hábito; sem ele, valem as configurações gerais. */
export interface HabitReminder {
  enabled: boolean;
  hour?: number;
  minute?: number;
}

/** Aviso com data e hora, separado do prazo (Fase 17B, item 1). No hábito, a hora vem do `HabitReminder`. */
export interface TaskReminder {
  at: Date;
  /** A hora escolhida pela pessoa, quando `at` veio de um "Adiar". */
  chosenAt?: Date;
  /** Quando a hora chegou e o servidor tentou avisar. Sem isto, ainda vai avisar. */
  firedAt?: Date;
  /** Chegou a algum aparelho. */
  sent?: boolean;
}

/** O que o usuário vê e mexe no mural: a tarefa em si, prazo, situação, recorrência e vínculos. */
export interface TaskCoreContext {
  /** Id em texto. `_id` repete o mesmo valor porque as respostas da API sempre o trouxeram. */
  id: string;
  _id: string;
  userId: string;
  name: string;
  description?: string;
  definitionOfDone?: string;
  successCriteria?: string;
  checklist?: Array<string | TaskChecklistEntry>;
  /** Ausente: tarefa sem prazo. */
  deadline?: Date;
  repeat?: TaskRepeat;
  notification?: Date;
  reminder?: TaskReminder;
  priority?: number;
  difficult?: number;
  status: TaskStatus;
  statusUpdatedAt?: Date;
  kanbanOrder: number;
  isConcluded: boolean;
  late: boolean;
  postponeCount?: number;
  project?: string;
  parentTaskId?: string;
  recurrency: string;
  parentRecurringId?: string;
  isRecurringInstance: boolean;
  recurringState: RecurringState;
  recurringRule?: TaskRecurrenceRule;
  /** A data que a regra deu à ocorrência (o prazo pode ser adiado). Ocorrência antiga não tem o campo. */
  recurringDate?: Date;
  /** Datas da regra que passaram em branco antes desta ocorrência. */
  recurringMissedBefore?: number;
  /** Meta semanal: quantas vezes ainda faltam na semana, contando esta. */
  goalLeft?: number;
  /** Só no modelo da série. */
  seriesStatus?: SeriesStatus;
  habitReminder?: HabitReminder;
  createdAt?: Date;
}

/** Como a tarefa entra no plano: estimativa (PERT, pomodoros), WBS, onda, marco, EVM e modo de trabalho. */
export interface TaskPlanningContext {
  pomodorosPlanned: number;
  pomodorosDid: number;
  pertOptimisticMinutes?: number;
  pertMostLikelyMinutes?: number;
  pertPessimisticMinutes?: number;
  pertExpectedMinutes?: number;
  pertVariance?: number;
  parentWbsNodeId?: string;
  wbsPath?: string;
  waveId?: string;
  waveSliceId?: string;
  generationBatchId?: string;
  milestoneId?: string;
  /** Ação de mitigação de um risco (butim de prevenção); só o servidor marca. */
  prevention?: boolean;
  evmProgress?: number;
  evmPlannedValueMinutes?: number;
  evmEarnedValueMinutes?: number;
  evmSchedulePerformanceIndex?: number;
  evmAlert?: string;
  microTaskType?: string;
  cognitiveMode?: string;
  contextTag?: string;
  /** Tema / tag. */
  themeTag?: string[];
  /** Kit de equipamento da Quest profunda (Fase 9, item 16). */
  kit?: TaskKitItem[];
}

export interface TaskKitItem {
  label: string;
  ready: boolean;
}

/** Quest (progresso, nível) ou Upkeep (manutenção, restaura um pilar da Durabilidade). Fase 9. */
export type TaskKind = 'quest' | 'upkeep';
/** Pilar da Durabilidade que um Upkeep restaura. */
export type TaskPillar = 'sleep' | 'food' | 'order';

/**
 * Onde uma pendência do "Encerrar o dia" fica guardada. Sem o campo, a tarefa está no jogo. `paused` é a ocorrência
 * aberta de um hábito pausado: também fica fora do jogo, mas volta ao retomar o hábito, não pela estante. `waiting` é a
 * que depende de alguém ou de algo (`TaskWaiting`).
 */
export type TaskShelf = 'parked' | 'archived' | 'paused' | 'waiting';
export const TASK_SHELVES: readonly TaskShelf[] = ['parked', 'archived', 'paused', 'waiting'];

/** De quem ou do quê a tarefa depende (Fase 17B, item 24). Os dias são AAAA-MM-DD, no relógio da pessoa. */
export interface TaskWaiting {
  for: string;
  since: string;
  /** Dia de cobrar. */
  followUpOn?: string;
}

export const TASK_KINDS: readonly TaskKind[] = ['quest', 'upkeep'];
export const TASK_PILLARS: readonly TaskPillar[] = ['sleep', 'food', 'order'];
/** Upkeep sem pilar escolhido restaura a Ordem (o mais genérico: ambiente e arrumação). */
export const DEFAULT_UPKEEP_PILLAR: TaskPillar = 'order';

/** O tipo da tarefa. Tarefa antiga, sem o campo, é Quest. O pilar só existe em Upkeep. */
export interface TaskClassificationContext {
  kind?: TaskKind;
  pillar?: TaskPillar;
  /** Escolhido só para esta tarefa; sem ele, vale o do projeto (`resolveWorkType`). */
  workType?: WorkType;
  /** Área da vida só deste hábito; sem ela, vale a do projeto. */
  areaId?: string;
  /** Âncora a que a tarefa está presa (Fase 9, Fatia 2): id do bloco da rotina ou `manual:...`, e o dia dela. */
  anchorBlockId?: string;
  anchorDay?: string;
  /** Estante (Fase 9, Fatia 6): `parked` = guardada sem aviso até a próxima janela planejada; `archived` = fora do jogo. */
  shelf?: TaskShelf;
  /** Dia (AAAA-MM-DD) em que foi para a estante. */
  shelvedDay?: string;
  /** Só com `shelf: 'waiting'`. */
  waiting?: TaskWaiting;
}

/** Rastreabilidade (RTM): de quais requisitos e itens de jornada a tarefa vem, e o risco apontado. */
export interface TaskTraceabilityContext {
  requirementIds?: string[];
  journeyItemIds?: string[];
  rtmRisk?: boolean;
  rtmRiskReason?: string;
}

/** A tarefa inteira, como o repositório devolve. */
export type TaskRecord = TaskCoreContext &
  TaskPlanningContext &
  TaskClassificationContext &
  TaskTraceabilityContext;

/** Campos que se pode gravar. `id`, `_id` e `createdAt` são do banco. */
export type TaskWritableFields = Omit<TaskRecord, 'id' | '_id'>;

/**
 * Mudança parcial de uma tarefa. `null` apaga o campo do documento (`$unset`); `undefined` ou ausente deixa como está.
 */
export type TaskPatch = { [K in keyof TaskWritableFields]?: TaskWritableFields[K] | null };

/** Dados de uma tarefa nova. Só o nome é obrigatório aqui; o schema completa o resto com os padrões. */
export type TaskDraft = Partial<Omit<TaskWritableFields, 'deadline'>> & {
  name: string;
  /** `null`: sem prazo. Ausente: hoje. */
  deadline?: Date | null;
};
