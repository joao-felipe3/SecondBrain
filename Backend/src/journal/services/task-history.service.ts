import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskHistory, type TaskHistoryType } from '../schemas/task-history.schema';

export interface TaskMoment {
  at: Date;
  from: string | null;
  to: string | null;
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
    const pick = (type: TaskHistoryType) =>
      rows.filter((row) => row.type === type).map(({ at, from, to }) => ({ at, from, to }));
    return { postponed: pick('postponed'), moved: pick('moved') };
  }
}
