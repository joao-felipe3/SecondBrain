import { TaskDraft, TaskPatch, TaskRecord } from '../domain/task.types';
import type { TrashedLink } from '../schemas/task-trash.schema';

/**
 * Filtro de tarefas em termos do domínio (Fase 7, item 6). Os campos se somam (E). O repositório traduz para a
 * consulta do banco; quem chama não monta filtro do Mongo.
 */
export interface TaskCriteria {
  ids?: string[];
  /** Tarefas de um projeto; `null` = tarefas sem projeto. */
  projectId?: string | null;
  projectIds?: string[];
  parentTaskId?: string;
  parentWbsNodeId?: string;
  waveId?: string;
  /** A tarefa recorrente e as ocorrências dela (`_id` ou `parentRecurringId` igual ao id). */
  recurringSeriesOf?: string;
  /** A próxima de uma repetição comum, criada quando esta foi concluída. */
  repeatedFrom?: string;
  /** Hábito: `microTaskType` "habit" ou com regra de recorrência. */
  habit?: boolean;
  /** `true`: `isConcluded`; `false`: ainda não concluída (campo falso ou ausente). */
  concluded?: boolean;
  /** `status` exato (texto, para aceitar o que vier da rota). */
  status?: string;
  /** `false`: status diferente de "done". */
  done?: boolean;
  /** `false`: ocorrência que não foi pulada. */
  skipped?: boolean;
  microTaskType?: string;
  /** Quest ou Upkeep (Fase 9); tarefa antiga, sem o campo, é Quest. */
  kind?: 'quest' | 'upkeep';
  /** Hábito desta área da vida. */
  areaId?: string;
  createdSince?: Date;
  /** Só tarefas com checklist em lista. */
  withChecklist?: boolean;
  /** Concluída (por `isConcluded` ou status "done") com `statusUpdatedAt` em [from, to). */
  finishedBetween?: { from: Date; to: Date };
  /** Prazo até esta data e (ainda aberta, ou mexida desde `openOrTouchedSince`): a janela de HP do jogo. */
  dueUntil?: { until: Date; openOrTouchedSince: Date };
  /** Estante (Fase 9, Fatia 6): `true` = guardada ou arquivada; `false` = no jogo (sem estante). */
  shelved?: boolean;
  /** Só as tarefas desta estante. */
  shelf?: 'parked' | 'archived';
  /** Presa a esta âncora neste dia (Fase 9). */
  anchoredTo?: { blockId: string; day: string };
  /** Com aviso marcado até esta hora e ainda não avisado. */
  reminderDue?: Date;
  /** Com o aviso marcado exatamente para esta hora. */
  reminderAt?: Date;
  /** Hábito com lembrete próprio ligado. */
  ownReminder?: boolean;
  /** Aberta e "desafiadora": dificuldade ≥ `difficult` ou pomodoros planejados ≥ `pomodorosPlanned`. */
  challenging?: { difficult: number; pomodorosPlanned: number };
}

export type TaskSortField =
  'createdAt' | 'deadline' | 'kanbanOrder' | 'priority' | 'statusUpdatedAt' | 'id';

export interface TaskFindOptions {
  /** Ordem dos campos importa: o primeiro decide, os seguintes desempatam. Sem prazo fica sempre no fim. */
  sort?: Array<[TaskSortField, 1 | -1]>;
  limit?: number;
}

export interface TaskInsertResult {
  inserted: TaskRecord[];
  /** Mensagem do banco quando parte do lote falhou (`ordered: false`); as que entraram estão em `inserted`. */
  error?: { message: string; failed: number };
}

/** Uma tarefa na lixeira, com as dependências que ela tinha. */
export interface TrashedTask {
  task: TaskRecord;
  links: TrashedLink[];
  deletedAt: Date;
}

/**
 * Único caminho de leitura e escrita da coleção `tasks` (Fase 7, item 6). Devolve `TaskRecord`, nunca documento:
 * não há `save()` fora daqui. É uma classe abstrata para servir de token de injeção.
 */
export abstract class TaskRepository {
  abstract findById(id: string): Promise<TaskRecord | null>;
  abstract find(criteria?: TaskCriteria, options?: TaskFindOptions): Promise<TaskRecord[]>;
  abstract findOne(criteria: TaskCriteria, options?: TaskFindOptions): Promise<TaskRecord | null>;
  abstract count(criteria?: TaskCriteria): Promise<number>;

  abstract create(draft: TaskDraft): Promise<TaskRecord>;
  /** Cria em lote. Com `ordered: false`, uma tarefa inválida não impede as outras. */
  abstract createMany(drafts: TaskDraft[], options?: { ordered?: boolean }): Promise<TaskInsertResult>;

  /** Aplica a mudança e devolve a tarefa como ficou, ou `null` se não existe. */
  abstract update(id: string, patch: TaskPatch): Promise<TaskRecord | null>;
  /** Incrementa `postponeCount` atomicamente quando o prazo de tarefa aberta avança de dia. */
  async incrementPostponeCount(id: string): Promise<TaskRecord | null> {
    const current = await this.findById(id);
    if (!current) return null;
    return this.update(id, { postponeCount: (current.postponeCount ?? 0) + 1 });
  }
  private readonly claimedOperations = new Set<string>();

  /** Reserva a contagem de um pomodoro. `false`: esta já foi pedida, e a tarefa não soma outra vez. */
  claimPomodoroOperation(id: string, operationId: string): Promise<boolean> {
    const key = `${id}:${operationId}`;
    if (this.claimedOperations.has(key)) return Promise.resolve(false);
    this.claimedOperations.add(key);
    return Promise.resolve(true);
  }

  /** A contagem não foi feita: o reenvio pode tentar de novo. */
  releasePomodoroOperation(id: string, operationId: string): Promise<void> {
    this.claimedOperations.delete(`${id}:${operationId}`);
    return Promise.resolve();
  }

  /** Uma mudança por tarefa, num lote só. Devolve quantas mudaram. */
  abstract updateEach(changes: Array<{ id: string; patch: TaskPatch }>): Promise<number>;
  /** A mesma mudança em todas as tarefas do filtro. Devolve quantas mudaram. */
  abstract updateMany(criteria: TaskCriteria, patch: TaskPatch): Promise<number>;

  /** Move para a lixeira e devolve a tarefa apagada, ou `null` se não existia. */
  abstract delete(id: string): Promise<TaskRecord | null>;
  /** Move para a lixeira as tarefas do filtro. Filtro vazio é recusado. Devolve quantas apagou. */
  abstract deleteMany(criteria: TaskCriteria): Promise<number>;

  /** O que está na lixeira e ainda não venceu, da mais recente para a mais antiga. */
  abstract findTrash(now?: Date): Promise<TrashedTask[]>;
  /** Tira da lixeira e devolve a tarefa como era, com o mesmo id, ou `null` se ela não está lá. */
  abstract restoreFromTrash(id: string): Promise<TaskRecord | null>;
  /** Guarda na lixeira as dependências da tarefa apagada. `false` se ela não está lá. */
  abstract keepTrashedLinks(id: string, links: TrashedLink[]): Promise<boolean>;
}
