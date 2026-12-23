import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { MomentFacts } from '../rules/moment-facts.util';
import { TaskHistory, type TaskHistoryType } from '../schemas/task-history.schema';

export interface TaskMoment {
  at: Date;
  from?: string | null;
  to?: string | null;
  facts?: MomentFacts | null;
}

export interface TaskEntry extends TaskMoment {
  taskId: string;
}

@Injectable()
export class TaskHistoryService {
  constructor(@InjectModel(TaskHistory.name) private readonly model: Model<TaskHistory>) {}

  async add(userId: string, taskId: string, type: TaskHistoryType, moment: TaskMoment): Promise<void> {
    await this.model.create({ userId, taskId, type, ...moment });
  }

  async of(userId: string, taskId: string): Promise<Record<TaskHistoryType, TaskMoment[]>> {
    const rows = await this.model
      .find({ userId: { $eq: userId }, taskId: { $eq: taskId } })
      .sort({ at: 1, _id: 1 })
      .lean();
    const pick = (type: TaskHistoryType) => rows.filter((row) => row.type === type);
    return { postponed: pick('postponed'), moved: pick('moved'), completed: pick('completed') };
  }

  /** O que aconteceu com todas as tarefas num período, do mais antigo para o mais novo. */
  async between(userId: string, type: TaskHistoryType, start: Date, end: Date): Promise<TaskEntry[]> {
    return this.model
      .find({ userId: { $eq: userId }, type: { $eq: type }, at: { $gte: start, $lt: end } })
      .sort({ at: 1, _id: 1 })
      .lean();
  }
}
