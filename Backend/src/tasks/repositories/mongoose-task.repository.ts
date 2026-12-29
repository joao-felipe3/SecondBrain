import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, SortOrder, Types } from 'mongoose';
import { dataChanges } from '../../shared/live/change-feed';
import { TaskDocument } from '../schemas/task.schema';
import { TRASH_DAYS, type TaskTrashDoc, type TrashedLink } from '../schemas/task-trash.schema';
import { TaskDraft, TaskPatch, TaskRecord } from '../domain/task.types';
import { sortTasks } from '../domain/task-order';
import { toTaskInsert, toTaskRecord, toTaskUpdate } from '../domain/task-record.mapper';
import {
  TaskCriteria,
  TaskFindOptions,
  TaskInsertResult,
  TaskRepository,
  TaskSortField,
  TrashedTask,
} from './task.repository';

// Sem o tipo do documento: o filtro leva ObjectId onde a classe declara texto (o Mongoose converte na consulta).
type Filter = QueryFilter<Record<string, unknown>>;

/** Filtro que não casa com nada: id que não é ObjectId não existe no banco. */
const NOTHING: Filter = { _id: { $in: [] } };

const isId = (value: string): boolean => Types.ObjectId.isValid(value);

const SORT_FIELD: Record<TaskSortField, string> = {
  createdAt: 'createdAt',
  deadline: 'deadline',
  kanbanOrder: 'kanbanOrder',
  priority: 'priority',
  statusUpdatedAt: 'statusUpdatedAt',
  id: '_id',
};

/** A parte do filtro que fala da situação da tarefa: concluída, feita, pulada. */
function addStateCriteria(criteria: TaskCriteria, filter: Filter, and: Filter[]): void {
  if (criteria.concluded === true) filter.isConcluded = true;
  if (criteria.concluded === false) filter.isConcluded = { $ne: true };
  if (criteria.status !== undefined) filter.status = String(criteria.status);
  if (criteria.done === false) and.push({ status: { $ne: 'done' } });
  if (criteria.done === true) and.push({ status: 'done' });
  if (criteria.skipped === false) filter.recurringState = { $ne: 'skipped' };
  if (criteria.skipped === true) filter.recurringState = 'skipped';
}

/** A parte do filtro que fala do tipo (Quest ou Upkeep) e da estante. */
function addPlaceCriteria(criteria: TaskCriteria, filter: Filter): void {
  if (criteria.kind) filter.kind = criteria.kind === 'upkeep' ? 'upkeep' : { $ne: 'upkeep' };
  if (criteria.shelved === false) filter.shelf = { $in: [null] };
  if (criteria.shelved === true) filter.shelf = { $in: ['parked', 'archived'] };
  if (criteria.shelf) filter.shelf = criteria.shelf;
}

/** Campos de texto que o filtro compara por igualdade. */
const PLAIN_FIELDS = ['parentWbsNodeId', 'waveId', 'microTaskType', 'areaId'] as const;

/** Traduz o filtro do domínio para o do Mongo. Exportado para os testes. */
export function toTaskFilter(criteria: TaskCriteria = {}): Filter {
  const and: Filter[] = [];
  const filter: Filter = {};

  if (criteria.ids) {
    const valid = criteria.ids.filter(isId);
    if (valid.length === 0) return NOTHING;
    filter._id = { $in: valid.map((id) => new Types.ObjectId(id)) };
  }
  if (criteria.projectId === null) filter.project = null;
  else if (criteria.projectId !== undefined) {
    if (!isId(criteria.projectId)) return NOTHING;
    filter.project = new Types.ObjectId(criteria.projectId);
  }
  if (criteria.projectIds) {
    const valid = criteria.projectIds.filter(isId);
    if (valid.length === 0) return NOTHING;
    filter.project = { $in: valid.map((id) => new Types.ObjectId(id)) };
  }
  if (criteria.parentTaskId !== undefined) {
    if (!isId(criteria.parentTaskId)) return NOTHING;
    filter.parentTaskId = new Types.ObjectId(criteria.parentTaskId);
  }
  for (const field of PLAIN_FIELDS) {
    if (criteria[field] !== undefined) filter[field] = String(criteria[field]);
  }
  if (criteria.recurringSeriesOf !== undefined) {
    if (!isId(criteria.recurringSeriesOf)) return NOTHING;
    const id = new Types.ObjectId(criteria.recurringSeriesOf);
    and.push({ $or: [{ _id: id }, { parentRecurringId: id }] });
  }
  if (criteria.repeatedFrom !== undefined) {
    if (!isId(criteria.repeatedFrom)) return NOTHING;
    filter['repeat.previousId'] = new Types.ObjectId(criteria.repeatedFrom);
  }
  if (criteria.habit) {
    and.push({ $or: [{ microTaskType: 'habit' }, { recurringRule: { $exists: true, $ne: null } }] });
  }
  addStateCriteria(criteria, filter, and);
  if (criteria.createdSince) filter.createdAt = { $gte: criteria.createdSince };
  if (criteria.withChecklist) {
    filter.checklist = { $exists: true, $ne: null, $type: 'array' };
    filter['checklist.0'] = { $exists: true };
  }
  if (criteria.finishedBetween) {
    and.push({ $or: [{ isConcluded: true }, { status: 'done' }] });
    and.push({
      statusUpdatedAt: { $gte: criteria.finishedBetween.from, $lt: criteria.finishedBetween.to },
    });
  }
  if (criteria.dueUntil) {
    and.push({ deadline: { $lte: criteria.dueUntil.until } });
    and.push({
      $or: [
        { isConcluded: { $ne: true } },
        { statusUpdatedAt: { $gte: criteria.dueUntil.openOrTouchedSince } },
      ],
    });
  }
  addPlaceCriteria(criteria, filter);
  if (criteria.anchoredTo) {
    filter.anchorBlockId = criteria.anchoredTo.blockId;
    filter.anchorDay = criteria.anchoredTo.day;
  }
  if (criteria.reminderDue) {
    and.push({ 'reminder.at': { $lte: criteria.reminderDue }, 'reminder.firedAt': null });
  }
  if (criteria.reminderAt) and.push({ 'reminder.at': criteria.reminderAt });
  if (criteria.ownReminder) filter['habitReminder.enabled'] = true;
  if (criteria.challenging) {
    and.push({ isConcluded: { $ne: true } });
    and.push({
      $or: [
        { difficult: { $gte: criteria.challenging.difficult } },
        { pomodorosPlanned: { $gte: criteria.challenging.pomodorosPlanned } },
      ],
    });
  }

  return and.length ? { ...filter, $and: and } : filter;
}

function toSort(options?: TaskFindOptions): Record<string, SortOrder> | undefined {
  if (!options?.sort?.length) return undefined;
  return Object.fromEntries(options.sort.map(([field, order]) => [SORT_FIELD[field], order]));
}

const isEmptyCriteria = (criteria: TaskCriteria): boolean =>
  Object.values(criteria).every((value) => value === undefined);

@Injectable()
export class MongooseTaskRepository extends TaskRepository {
  constructor(
    @InjectModel('Task') private readonly model: Model<TaskDocument>,
    @InjectModel('TaskTrash') private readonly trash: Model<TaskTrashDoc>,
  ) {
    super();
  }

  async findById(id: string): Promise<TaskRecord | null> {
    if (!id || !isId(String(id))) return null;
    const doc = await this.model.findById(String(id)).lean().exec();
    return doc ? toTaskRecord(doc) : null;
  }

  async find(criteria: TaskCriteria = {}, options?: TaskFindOptions): Promise<TaskRecord[]> {
    // o Mongo põe quem não tem prazo na frente: com limite, as tarefas sem prazo tomariam a lista
    if (options?.sort?.some(([field]) => field === 'deadline')) {
      const docs = await this.model.find(toTaskFilter(criteria)).lean().exec();
      const sorted = sortTasks(
        docs.map((doc) => toTaskRecord(doc)),
        options.sort,
      );
      return options.limit ? sorted.slice(0, options.limit) : sorted;
    }
    let query = this.model.find(toTaskFilter(criteria));
    const sort = toSort(options);
    if (sort) query = query.sort(sort);
    if (options?.limit) query = query.limit(options.limit);
    const docs = await query.lean().exec();
    return docs.map((doc) => toTaskRecord(doc));
  }

  async findOne(criteria: TaskCriteria, options?: TaskFindOptions): Promise<TaskRecord | null> {
    const [first] = await this.find(criteria, { ...options, limit: 1 });
    return first ?? null;
  }

  async count(criteria: TaskCriteria = {}): Promise<number> {
    return this.model.countDocuments(toTaskFilter(criteria)).exec();
  }

  async create(draft: TaskDraft): Promise<TaskRecord> {
    const doc = await this.model.create(toTaskInsert(draft));
    return toTaskRecord(doc);
  }

  async createMany(drafts: TaskDraft[], options?: { ordered?: boolean }): Promise<TaskInsertResult> {
    if (drafts.length === 0) return { inserted: [] };
    try {
      const docs = await this.model.insertMany(
        drafts.map((draft) => toTaskInsert(draft)),
        { ordered: Boolean(options?.ordered) },
      );
      return { inserted: docs.map((doc) => toTaskRecord(doc)) };
    } catch (err: unknown) {
      const failure = err as { message?: string; insertedDocs?: unknown[]; writeErrors?: unknown[] };
      const inserted = (failure.insertedDocs ?? []).map((doc) => toTaskRecord(doc));
      return {
        inserted,
        error: {
          message: String(failure.message ?? err),
          failed: Array.isArray(failure.writeErrors)
            ? failure.writeErrors.length
            : drafts.length - inserted.length,
        },
      };
    }
  }

  async update(id: string, patch: TaskPatch): Promise<TaskRecord | null> {
    if (!id || !isId(String(id))) return null;
    const update = toTaskUpdate(patch);
    if (!update.$set && !update.$unset) return this.findById(id);
    const doc = await this.model
      .findByIdAndUpdate(String(id), update, { returnDocument: 'after' })
      .lean()
      .exec();
    return doc ? toTaskRecord(doc) : null;
  }

  override async incrementPostponeCount(id: string): Promise<TaskRecord | null> {
    if (!id || !isId(String(id))) return null;
    const doc = await this.model
      .findByIdAndUpdate(
        String(id),
        { $inc: { postponeCount: 1 }, $set: { statusUpdatedAt: new Date() } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    return doc ? toTaskRecord(doc) : null;
  }

  override async claimPomodoroOperation(id: string, operationId: string): Promise<boolean> {
    if (!isId(String(id))) return false;
    const { modifiedCount } = await this.model
      .updateOne(
        { _id: String(id), pomodoroOperations: { $ne: String(operationId) } },
        { $push: { pomodoroOperations: { $each: [String(operationId)], $slice: -50 } } },
      )
      .exec();
    return modifiedCount > 0;
  }

  override async releasePomodoroOperation(id: string, operationId: string): Promise<void> {
    if (!isId(String(id))) return;
    await this.model
      .updateOne({ _id: String(id) }, { $pull: { pomodoroOperations: String(operationId) } })
      .exec();
  }

  async updateEach(changes: Array<{ id: string; patch: TaskPatch }>): Promise<number> {
    const ops = changes
      .filter((change) => isId(String(change.id)))
      .map((change) => ({
        id: new Types.ObjectId(String(change.id)),
        update: toTaskUpdate(change.patch),
      }))
      .filter((change) => change.update.$set || change.update.$unset)
      .map((change) => ({ updateOne: { filter: { _id: change.id }, update: change.update } }));
    if (ops.length === 0) return 0;
    const result = await this.model.bulkWrite(ops, {
      ordered: false,
    });
    return result.modifiedCount;
  }

  async updateMany(criteria: TaskCriteria, patch: TaskPatch): Promise<number> {
    if (isEmptyCriteria(criteria)) throw new Error('updateMany sem filtro mudaria todas as tarefas');
    const update = toTaskUpdate(patch);
    if (!update.$set && !update.$unset) return 0;
    const result = await this.model.updateMany(toTaskFilter(criteria), update).exec();
    return result.modifiedCount;
  }

  async delete(id: string): Promise<TaskRecord | null> {
    if (!id || !isId(String(id))) return null;
    const doc = await this.model.findById(String(id)).lean().exec();
    if (!doc) return null;
    await this.moveToTrash([doc]);
    return toTaskRecord(doc);
  }

  async deleteMany(criteria: TaskCriteria): Promise<number> {
    if (isEmptyCriteria(criteria)) throw new Error('deleteMany sem filtro apagaria todas as tarefas');
    return this.moveToTrash(await this.model.find(toTaskFilter(criteria)).lean().exec());
  }

  async findTrash(now = new Date()): Promise<TrashedTask[]> {
    // o Mongo limpa os vencidos de tempos em tempos; o filtro garante o prazo no intervalo
    const since = new Date(now.getTime() - TRASH_DAYS * 24 * 60 * 60 * 1000);
    const rows = await this.trash
      .find({ deletedAt: { $gt: since } })
      .sort({ deletedAt: -1 })
      .lean()
      .exec();
    return rows.map((row) => ({
      task: toTaskRecord(row.doc),
      links: row.links ?? [],
      deletedAt: row.deletedAt,
    }));
  }

  async restoreFromTrash(id: string): Promise<TaskRecord | null> {
    if (!id || !isId(String(id))) return null;
    const row = await this.trash.findById(String(id)).lean().exec();
    if (!row) return null;
    // direto na coleção: a tarefa volta idêntica, sem passar de novo pelos padrões e datas do schema
    try {
      await this.model.collection.insertOne(row.doc);
    } catch (error) {
      // dois pedidos ao mesmo tempo: o outro já a trouxe de volta
      if ((error as { code?: number }).code !== 11000) throw error;
    }
    await this.trash.deleteOne({ _id: row._id }).exec();
    const restored = await this.findById(id);
    if (restored) {
      dataChanges.notify({
        source: 'task',
        projectId: restored.project ?? undefined,
        userId: restored.userId,
      });
    }
    return restored;
  }

  async keepTrashedLinks(id: string, links: TrashedLink[]): Promise<boolean> {
    if (!isId(String(id))) return false;
    const result = await this.trash
      .updateOne({ _id: new Types.ObjectId(id) }, { $push: { links: { $each: links } } })
      .exec();
    return result.matchedCount > 0;
  }

  /** Copia antes de apagar: se a cópia falhar, a tarefa continua onde está. */
  private async moveToTrash(docs: Array<{ _id: Types.ObjectId }>): Promise<number> {
    if (docs.length === 0) return 0;
    const deletedAt = new Date();
    await this.trash.bulkWrite(
      docs.map((doc) => ({
        replaceOne: {
          filter: { _id: doc._id },
          replacement: { doc, links: [], deletedAt } as never,
          upsert: true,
        },
      })),
    );
    const result = await this.model.deleteMany({ _id: { $in: docs.map((doc) => doc._id) } }).exec();
    return result.deletedCount;
  }
}
