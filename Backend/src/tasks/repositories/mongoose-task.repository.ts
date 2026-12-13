import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, SortOrder, Types } from 'mongoose';
import { TaskDocument } from '../schemas/task.schema';
import { TaskDraft, TaskPatch, TaskRecord } from '../domain/task.types';
import { toTaskInsert, toTaskRecord, toTaskUpdate } from '../domain/task-record.mapper';
import {
  TaskCriteria,
  TaskFindOptions,
  TaskInsertResult,
  TaskRepository,
  TaskSortField,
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
  if (criteria.parentWbsNodeId !== undefined) filter.parentWbsNodeId = String(criteria.parentWbsNodeId);
  if (criteria.waveId !== undefined) filter.waveId = String(criteria.waveId);
  if (criteria.recurringSeriesOf !== undefined) {
    if (!isId(criteria.recurringSeriesOf)) return NOTHING;
    const id = new Types.ObjectId(criteria.recurringSeriesOf);
    and.push({ $or: [{ _id: id }, { parentRecurringId: id }] });
  }
  if (criteria.habit) {
    and.push({ $or: [{ microTaskType: 'habit' }, { recurringRule: { $exists: true, $ne: null } }] });
  }
  if (criteria.concluded === true) filter.isConcluded = true;
  if (criteria.concluded === false) filter.isConcluded = { $ne: true };
  if (criteria.status !== undefined) filter.status = String(criteria.status);
  if (criteria.done === false) and.push({ status: { $ne: 'done' } });
  if (criteria.done === true) and.push({ status: 'done' });
  if (criteria.skipped === false) filter.recurringState = { $ne: 'skipped' };
  if (criteria.skipped === true) filter.recurringState = 'skipped';
  if (criteria.microTaskType !== undefined) filter.microTaskType = String(criteria.microTaskType);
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
  if (criteria.shelved === false) filter.shelf = { $in: [null] };
  if (criteria.shelved === true) filter.shelf = { $in: ['parked', 'archived'] };
  if (criteria.shelf) filter.shelf = criteria.shelf;
  if (criteria.anchoredTo) {
    filter.anchorBlockId = criteria.anchoredTo.blockId;
    filter.anchorDay = criteria.anchoredTo.day;
  }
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
  constructor(@InjectModel('Task') private readonly model: Model<TaskDocument>) {
    super();
  }

  async findById(id: string): Promise<TaskRecord | null> {
    if (!id || !isId(String(id))) return null;
    const doc = await this.model.findById(String(id)).lean().exec();
    return doc ? toTaskRecord(doc) : null;
  }

  async find(criteria: TaskCriteria = {}, options?: TaskFindOptions): Promise<TaskRecord[]> {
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
    const doc = await this.model.findByIdAndDelete(String(id)).lean().exec();
    return doc ? toTaskRecord(doc) : null;
  }

  async deleteMany(criteria: TaskCriteria): Promise<number> {
    if (isEmptyCriteria(criteria)) throw new Error('deleteMany sem filtro apagaria todas as tarefas');
    const result = await this.model.deleteMany(toTaskFilter(criteria)).exec();
    return result.deletedCount;
  }
}
