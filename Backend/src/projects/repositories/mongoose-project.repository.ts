import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { QueryFilter, Model, Types } from 'mongoose';
import { ProjectDocument } from '../schemas/project.schema';
import { ProjectDraft, ProjectPatch, ProjectRecord } from '../domain/project.types';
import { toProjectInsert, toProjectRecord, toProjectUpdate } from '../domain/project-record.mapper';
import { ProjectCriteria, ProjectRepository } from './project.repository';

type Filter = QueryFilter<ProjectDocument>;

const NOTHING: Filter = { _id: { $in: [] } };
const isId = (value: string): boolean => Types.ObjectId.isValid(String(value));

/** Traduz o filtro do domínio para o do Mongo. Exportado para os testes. */
export function toProjectFilter(criteria: ProjectCriteria = {}): Filter {
  const filter: Filter = {};
  if (criteria.ids) {
    const valid = criteria.ids.filter(isId);
    if (valid.length === 0) return NOTHING;
    filter._id = { $in: valid.map((id) => new Types.ObjectId(id)) };
  }
  if (criteria.kind !== undefined) filter.kind = criteria.kind;
  if (criteria.name !== undefined) filter.name = String(criteria.name);
  return filter;
}

@Injectable()
export class MongooseProjectRepository extends ProjectRepository {
  constructor(@InjectModel('Project') private readonly model: Model<ProjectDocument>) {
    super();
  }

  async findById(id: string): Promise<ProjectRecord | null> {
    if (!id || !isId(id)) return null;
    const doc = await this.model.findById(String(id)).lean().exec();
    return doc ? toProjectRecord(doc) : null;
  }

  async find(criteria: ProjectCriteria = {}): Promise<ProjectRecord[]> {
    const docs = await this.model.find(toProjectFilter(criteria)).lean().exec();
    return docs.map((doc) => toProjectRecord(doc));
  }

  async findOne(criteria: ProjectCriteria): Promise<ProjectRecord | null> {
    const doc = await this.model.findOne(toProjectFilter(criteria)).lean().exec();
    return doc ? toProjectRecord(doc) : null;
  }

  async exists(id: string): Promise<boolean> {
    if (!id || !isId(id)) return false;
    return (await this.model.exists({ _id: String(id) })) !== null;
  }

  async create(draft: ProjectDraft): Promise<ProjectRecord> {
    const doc = await this.model.create(toProjectInsert(draft));
    return toProjectRecord(doc);
  }

  async findOrCreate(criteria: ProjectCriteria, draft: ProjectDraft): Promise<ProjectRecord> {
    const doc = await this.model
      .findOneAndUpdate(
        toProjectFilter(criteria),
        { $setOnInsert: toProjectInsert(draft) },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      )
      .lean()
      .exec();
    return toProjectRecord(doc);
  }

  async update(id: string, patch: ProjectPatch): Promise<ProjectRecord | null> {
    if (!id || !isId(id)) return null;
    const update = toProjectUpdate(patch);
    if (!update.$set && !update.$unset) return this.findById(id);
    const doc = await this.model
      .findByIdAndUpdate(String(id), update, { returnDocument: 'after', runValidators: true })
      .lean()
      .exec();
    return doc ? toProjectRecord(doc) : null;
  }

  async updateIfStatus(id: string, expectedStatus: string, patch: ProjectPatch): Promise<boolean> {
    if (!id || !isId(id)) return false;
    const update = toProjectUpdate(patch);
    if (!update.$set && !update.$unset) return false;
    const result = await this.model
      .updateOne({ _id: new Types.ObjectId(String(id)), status: expectedStatus }, update)
      .exec();
    return result.modifiedCount > 0;
  }

  async addHoursWorked(id: string, hours: number): Promise<ProjectRecord | null> {
    if (!id || !isId(id)) return null;
    const delta = Number.isFinite(hours) ? hours : 0;
    const doc = await this.model
      .findByIdAndUpdate(
        String(id),
        [
          {
            $set: {
              totalHoursWorked: { $max: [0, { $add: [{ $ifNull: ['$totalHoursWorked', 0] }, delta] }] },
            },
          },
        ],
        // o Mongoose 9 só aceita atualização em pipeline com a opção explícita
        { returnDocument: 'after', updatePipeline: true },
      )
      .lean()
      .exec();
    return doc ? toProjectRecord(doc) : null;
  }

  async linkTask(projectId: string, taskId: string): Promise<void> {
    if (!isId(projectId) || !isId(taskId)) return;
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(projectId) },
        { $addToSet: { tasks: new Types.ObjectId(taskId) } },
      )
      .exec();
  }

  async unlinkTask(projectId: string, taskId: string): Promise<void> {
    if (!isId(projectId) || !isId(taskId)) return;
    await this.model
      .updateOne(
        { _id: new Types.ObjectId(projectId) },
        { $pull: { tasks: new Types.ObjectId(taskId) } },
      )
      .exec();
  }

  async setYearlyGoal(projectId: string, year: number, goal: string | null): Promise<void> {
    if (!isId(projectId)) return;
    const _id = new Types.ObjectId(projectId);
    await this.model.updateOne({ _id }, { $pull: { yearlyGoals: { year } } }).exec();
    if (goal !== null) {
      await this.model.updateOne({ _id }, { $push: { yearlyGoals: { year, goal } } }).exec();
    }
  }

  async delete(id: string): Promise<boolean> {
    if (!id || !isId(id)) return false;
    return (await this.model.findByIdAndDelete(String(id)).lean().exec()) !== null;
  }
}
