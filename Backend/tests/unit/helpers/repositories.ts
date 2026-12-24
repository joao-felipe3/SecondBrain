import { Types } from 'mongoose';
import { idOf } from '@src/shared/persistence/plain';
import { toTaskRecord, toTaskUpdate, toTaskInsert } from '@src/tasks/domain/task-record.mapper';
import type { TaskDraft, TaskPatch, TaskRecord } from '@src/tasks/domain/task.types';
import {
  TaskRepository,
  type TaskCriteria,
  type TaskFindOptions,
  type TaskInsertResult,
  type TrashedTask,
} from '@src/tasks/repositories/task.repository';
import {
  toProjectInsert,
  toProjectRecord,
  toProjectUpdate,
} from '@src/projects/domain/project-record.mapper';
import type { ProjectDraft, ProjectPatch, ProjectRecord } from '@src/projects/domain/project.types';
import { ProjectRepository, type ProjectCriteria } from '@src/projects/repositories/project.repository';

/**
 * Repositórios em memória para os testes de serviço (Fase 7, item 6): o teste semeia tarefas e projetos e confere o
 * que ficou gravado, sem simular o Model do Mongoose. O filtro segue o mesmo contrato do `MongooseTaskRepository`
 * (conferido contra o banco em `tests/unit/tasks/repositories/mongoose-task.repository.spec.ts`).
 */

type Raw = Record<string, unknown>;

function applyUpdate<T extends Raw>(current: T, update: { $set?: Raw; $unset?: Raw }): T {
  const next: Raw = { ...current, ...(update.$set ?? {}) };
  for (const key of Object.keys(update.$unset ?? {})) delete next[key];
  return next as T;
}

const isEmptyCriteria = (criteria: object): boolean =>
  Object.values(criteria).every((value) => value === undefined);

const time = (value: unknown): number => (value ? new Date(value as string).getTime() : NaN);

function matchesTask(task: TaskRecord, c: TaskCriteria): boolean {
  if (c.ids && !c.ids.includes(task.id)) return false;
  if (c.projectId === null && task.project) return false;
  if (typeof c.projectId === 'string' && task.project !== c.projectId) return false;
  if (c.projectIds && !c.projectIds.includes(task.project ?? '')) return false;
  if (c.parentTaskId !== undefined && task.parentTaskId !== c.parentTaskId) return false;
  if (c.parentWbsNodeId !== undefined && task.parentWbsNodeId !== String(c.parentWbsNodeId))
    return false;
  if (c.waveId !== undefined && task.waveId !== String(c.waveId)) return false;
  if (
    c.recurringSeriesOf !== undefined &&
    task.id !== c.recurringSeriesOf &&
    task.parentRecurringId !== c.recurringSeriesOf
  ) {
    return false;
  }
  if (c.habit && task.microTaskType !== 'habit' && !task.recurringRule) return false;
  if (c.concluded === true && !task.isConcluded) return false;
  if (c.concluded === false && task.isConcluded) return false;
  if (c.status !== undefined && task.status !== c.status) return false;
  if (c.done === false && task.status === 'done') return false;
  if (c.done === true && task.status !== 'done') return false;
  if (c.skipped === false && task.recurringState === 'skipped') return false;
  if (c.skipped === true && task.recurringState !== 'skipped') return false;
  if (c.microTaskType !== undefined && task.microTaskType !== c.microTaskType) return false;
  if (c.createdSince && !(time(task.createdAt) >= c.createdSince.getTime())) return false;
  if (c.withChecklist && !(Array.isArray(task.checklist) && task.checklist.length > 0)) return false;
  if (c.finishedBetween) {
    const finished = task.isConcluded || task.status === 'done';
    const at = time(task.statusUpdatedAt);
    if (!finished || !(at >= c.finishedBetween.from.getTime() && at < c.finishedBetween.to.getTime())) {
      return false;
    }
  }
  if (c.dueUntil) {
    if (!(time(task.deadline) <= c.dueUntil.until.getTime())) return false;
    const touched = time(task.statusUpdatedAt) >= c.dueUntil.openOrTouchedSince.getTime();
    if (task.isConcluded && !touched) return false;
  }
  if (c.shelved === false && task.shelf) return false;
  if (c.shelved === true && !task.shelf) return false;
  if (c.shelf && task.shelf !== c.shelf) return false;
  if (c.anchoredTo) {
    if (task.anchorBlockId !== c.anchoredTo.blockId || task.anchorDay !== c.anchoredTo.day) return false;
  }
  if (c.challenging) {
    if (task.isConcluded) return false;
    const hard = (task.difficult ?? -Infinity) >= c.challenging.difficult;
    const long = (task.pomodorosPlanned ?? -Infinity) >= c.challenging.pomodorosPlanned;
    if (!hard && !long) return false;
  }
  return true;
}

function sortTasks(tasks: TaskRecord[], options?: TaskFindOptions): TaskRecord[] {
  if (!options?.sort?.length) return tasks;
  const valueOf = (task: TaskRecord, field: string): number | string => {
    const value = field === 'id' ? task.id : (task as unknown as Raw)[field];
    if (value instanceof Date) return value.getTime();
    if (typeof value === 'number' || typeof value === 'string') return value;
    return -Infinity; // como no Mongo: ausente vem antes na ordem crescente
  };
  return [...tasks].sort((a, b) => {
    for (const [field, order] of options.sort ?? []) {
      const va = valueOf(a, field);
      const vb = valueOf(b, field);
      if (va < vb) return -order;
      if (va > vb) return order;
    }
    return 0;
  });
}

export class InMemoryTaskRepository extends TaskRepository {
  readonly rows = new Map<string, TaskRecord>();
  readonly trash = new Map<string, TrashedTask>();

  /** Semeia tarefas como estariam no banco (campos faltando recebem os padrões do mapeador; aceita doc parcial). */
  seed(...tasks: Raw[]): TaskRecord[] {
    return tasks.map((task) => {
      const id = idOf(task.id ?? task._id) ?? new Types.ObjectId().toHexString();
      const record = toTaskRecord({ name: 'Tarefa', deadline: new Date(), ...task, _id: id });
      this.rows.set(id, record);
      return record;
    });
  }

  all(): TaskRecord[] {
    return [...this.rows.values()];
  }

  get(id: string): TaskRecord | undefined {
    return this.rows.get(id);
  }

  async findById(id: string): Promise<TaskRecord | null> {
    return this.rows.get(String(id)) ?? null;
  }

  async find(criteria: TaskCriteria = {}, options?: TaskFindOptions): Promise<TaskRecord[]> {
    const found = sortTasks(
      this.all().filter((task) => matchesTask(task, criteria)),
      options,
    );
    return options?.limit ? found.slice(0, options.limit) : found;
  }

  async findOne(criteria: TaskCriteria, options?: TaskFindOptions): Promise<TaskRecord | null> {
    return (await this.find(criteria, { ...options, limit: 1 }))[0] ?? null;
  }

  async count(criteria: TaskCriteria = {}): Promise<number> {
    return (await this.find(criteria)).length;
  }

  async create(draft: TaskDraft): Promise<TaskRecord> {
    const id = new Types.ObjectId().toHexString();
    const record = toTaskRecord({ createdAt: new Date(), ...toTaskInsert(draft), _id: id });
    this.rows.set(id, record);
    return record;
  }

  async createMany(drafts: TaskDraft[]): Promise<TaskInsertResult> {
    const inserted: TaskRecord[] = [];
    for (const draft of drafts) inserted.push(await this.create(draft));
    return { inserted };
  }

  async update(id: string, patch: TaskPatch): Promise<TaskRecord | null> {
    const current = this.rows.get(String(id));
    if (!current) return null;
    const next = toTaskRecord(applyUpdate(current as unknown as Raw, toTaskUpdate(patch)));
    this.rows.set(current.id, next);
    return next;
  }

  async updateEach(changes: Array<{ id: string; patch: TaskPatch }>): Promise<number> {
    let changed = 0;
    for (const change of changes) if (await this.update(change.id, change.patch)) changed += 1;
    return changed;
  }

  async updateMany(criteria: TaskCriteria, patch: TaskPatch): Promise<number> {
    if (isEmptyCriteria(criteria)) throw new Error('updateMany sem filtro mudaria todas as tarefas');
    const targets = await this.find(criteria);
    for (const task of targets) await this.update(task.id, patch);
    return targets.length;
  }

  async delete(id: string): Promise<TaskRecord | null> {
    const current = this.rows.get(String(id)) ?? null;
    if (current) this.moveToTrash(current);
    return current;
  }

  async deleteMany(criteria: TaskCriteria): Promise<number> {
    if (isEmptyCriteria(criteria)) throw new Error('deleteMany sem filtro apagaria todas as tarefas');
    const targets = await this.find(criteria);
    for (const task of targets) this.moveToTrash(task);
    return targets.length;
  }

  private moveToTrash(task: TaskRecord): void {
    this.trash.set(task.id, { task, links: [], deletedAt: new Date() });
    this.rows.delete(task.id);
  }

  async findTrash(now = new Date()): Promise<TrashedTask[]> {
    const since = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    return [...this.trash.values()]
      .filter((row) => row.deletedAt.getTime() > since)
      .sort((a, b) => b.deletedAt.getTime() - a.deletedAt.getTime());
  }

  async restoreFromTrash(id: string): Promise<TaskRecord | null> {
    const row = this.trash.get(String(id));
    if (!row) return null;
    this.trash.delete(row.task.id);
    this.rows.set(row.task.id, row.task);
    return row.task;
  }

  async keepTrashedLinks(id: string, links: TrashedTask['links']): Promise<boolean> {
    const row = this.trash.get(String(id));
    if (!row) return false;
    row.links.push(...links);
    return true;
  }
}

export class InMemoryProjectRepository extends ProjectRepository {
  readonly rows = new Map<string, ProjectRecord>();

  seed(...projects: Raw[]): ProjectRecord[] {
    return projects.map((project) => {
      const id = idOf(project.id ?? project._id) ?? new Types.ObjectId().toHexString();
      const record = toProjectRecord({ name: 'Projeto', status: 'active', ...project, _id: id });
      this.rows.set(id, record);
      return record;
    });
  }

  all(): ProjectRecord[] {
    return [...this.rows.values()];
  }

  get(id: string): ProjectRecord | undefined {
    return this.rows.get(id);
  }

  private matches(project: ProjectRecord, c: ProjectCriteria): boolean {
    if (c.ids && !c.ids.includes(project.id)) return false;
    if (c.kind !== undefined && project.kind !== c.kind) return false;
    if (c.name !== undefined && project.name !== c.name) return false;
    return true;
  }

  async findById(id: string): Promise<ProjectRecord | null> {
    return this.rows.get(String(id)) ?? null;
  }

  async find(criteria: ProjectCriteria = {}): Promise<ProjectRecord[]> {
    return this.all().filter((project) => this.matches(project, criteria));
  }

  async findOne(criteria: ProjectCriteria): Promise<ProjectRecord | null> {
    return (await this.find(criteria))[0] ?? null;
  }

  async exists(id: string): Promise<boolean> {
    return this.rows.has(String(id));
  }

  async create(draft: ProjectDraft): Promise<ProjectRecord> {
    const id = new Types.ObjectId().toHexString();
    const record = toProjectRecord({ ...toProjectInsert(draft), _id: id });
    this.rows.set(id, record);
    return record;
  }

  async findOrCreate(criteria: ProjectCriteria, draft: ProjectDraft): Promise<ProjectRecord> {
    return (await this.findOne(criteria)) ?? this.create(draft);
  }

  async update(id: string, patch: ProjectPatch): Promise<ProjectRecord | null> {
    const current = this.rows.get(String(id));
    if (!current) return null;
    const next = toProjectRecord(applyUpdate(current as unknown as Raw, toProjectUpdate(patch)));
    this.rows.set(current.id, next);
    return next;
  }

  async addHoursWorked(id: string, hours: number): Promise<ProjectRecord | null> {
    const current = this.rows.get(String(id));
    if (!current) return null;
    const delta = Number.isFinite(hours) ? hours : 0;
    return this.update(id, { totalHoursWorked: Math.max(0, (current.totalHoursWorked || 0) + delta) });
  }

  async updateIfStatus(id: string, expectedStatus: string, patch: ProjectPatch): Promise<boolean> {
    const current = this.rows.get(String(id));
    if (!current || current.status !== expectedStatus) return false;
    await this.update(id, patch);
    return true;
  }

  async linkTask(projectId: string, taskId: string): Promise<void> {
    const current = this.rows.get(projectId);
    if (current && !current.tasks.includes(taskId)) {
      await this.update(projectId, { tasks: [...current.tasks, taskId] });
    }
  }

  async unlinkTask(projectId: string, taskId: string): Promise<void> {
    const current = this.rows.get(projectId);
    if (current) await this.update(projectId, { tasks: current.tasks.filter((t) => t !== taskId) });
  }

  async setYearlyGoal(projectId: string, year: number, goal: string | null): Promise<void> {
    const current = this.rows.get(projectId);
    if (!current) return;
    const others = current.yearlyGoals.filter((g) => g.year !== year);
    await this.update(projectId, { yearlyGoals: goal === null ? others : [...others, { year, goal }] });
  }

  async delete(id: string): Promise<boolean> {
    return this.rows.delete(String(id));
  }
}
