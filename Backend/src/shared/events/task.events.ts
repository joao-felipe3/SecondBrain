import { DomainEvent } from './domain-event';
import { idText, taskSnapshotOf, type TaskSnapshot } from './snapshot';

/**
 * Eventos das tarefas. O construtor aceita o documento Mongoose (como os serviços têm em mãos) e guarda só o
 * retrato puro. O dono vem da própria tarefa (`userId`, P-03) e, sem ele, é o usuário padrão.
 */
abstract class TaskEvent extends DomainEvent {
  protected constructor(task?: TaskSnapshot | null) {
    super(typeof task?.userId === 'string' ? task.userId : undefined);
  }
}

const projectOf = (task: TaskSnapshot, projectId?: string) =>
  projectId || idText(task.project) || undefined;

/** `task.created` */
export class TaskCreatedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(task: unknown, projectId?: string) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot, projectId);
  }
}

/** `task.completed`: a tarefa foi concluída agora (concluir de novo não emite). */
export class TaskCompletedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(
    task: unknown,
    projectId?: string,
    /** Horas que faltavam pelo planejado e que a conclusão dá como feitas. */
    readonly remainingHours: number = 0,
    readonly completedAt: Date = new Date(),
  ) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot, projectId);
  }
}

/** `task.reopened`: uma tarefa concluída voltou a ficar aberta. O que ela já rendeu e as horas contadas ficam. */
export class TaskReopenedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(task: unknown, projectId?: string) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot, projectId);
  }
}

/** `task.recurring_skipped`: uma ocorrência de hábito foi pulada; a sequência continua. */
export class TaskRecurringSkippedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(
    task: unknown,
    projectId?: string,
    readonly skippedAt: Date = new Date(),
  ) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot, projectId);
  }
}

/** `task.deleted` */
export class TaskDeletedEvent extends TaskEvent {
  constructor(
    readonly taskId: string,
    readonly projectId?: string,
  ) {
    super();
  }
}

/** `task.status_moved`: a tarefa mudou de coluna no mural, sem concluir (concluir emite `task.completed`). */
export class TaskStatusMovedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(
    task: unknown,
    readonly previousStatus: string,
    readonly newStatus: string,
    projectId?: string,
  ) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot, projectId);
  }
}

/** `task.progress_updated`: avanço sem conclusão (pomodoro feito) ou pedido de recalcular o projeto. */
export class TaskProgressUpdatedEvent extends TaskEvent {
  constructor(
    readonly taskId: string,
    readonly projectId?: string,
    readonly pomodorosCount?: number,
    readonly hoursDelta: number = 0,
    readonly source: 'pomodoro' | 'completion' | 'manual' = 'pomodoro',
  ) {
    super();
  }
}

/** `task.updated` */
export class TaskUpdatedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(
    task: unknown,
    projectId?: string,
    readonly oldProjectId?: string,
  ) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot, projectId);
  }
}

/** `task.bulk_created`: várias tarefas de uma vez (geração da WBS). Leva só os ids, não as tarefas. */
export class BulkTasksCreatedEvent extends TaskEvent {
  readonly taskIds: string[];

  constructor(
    tasks: readonly unknown[],
    readonly projectIds: string[],
  ) {
    super();
    this.taskIds = (tasks ?? []).map((task) => idText((task as { _id?: unknown })?._id)).filter(Boolean);
  }
}

/** `task.postponed`: prazo de tarefa aberta avançou de dia (`postponeCount` incrementado). Fase 11, Fatia 3. */
export class TaskPostponedEvent extends TaskEvent {
  readonly task: TaskSnapshot;
  readonly projectId?: string;

  constructor(
    task: unknown,
    readonly postponeCount: number,
    readonly previousDeadline?: Date,
    readonly newDeadline?: Date,
  ) {
    const snapshot = taskSnapshotOf(task);
    super(snapshot);
    this.task = snapshot;
    this.projectId = projectOf(snapshot);
  }
}
