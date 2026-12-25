import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { TaskRepository } from '../tasks/repositories/task.repository';
import type { ChooseWeekPrioritiesDto } from './week-priorities.dto';
import { WeekPriorities, type WeekPriority } from './week-priorities.schema';

export interface WeekPrioritiesView {
  /** Dia local da escolha; `null` enquanto a pessoa nunca escolheu. */
  chosenOn: string | null;
  items: Array<{ id: string; name: string; taskId: string | null; done: boolean }>;
}

/** Até três prioridades, só para ficarem à vista: não mudam a ordem do plano nem valem XP. */
@Injectable()
export class WeekPrioritiesService {
  constructor(
    @InjectModel(WeekPriorities.name) private readonly model: Model<WeekPriorities>,
    private readonly tasks: TaskRepository,
  ) {}

  async view(userId: string): Promise<WeekPrioritiesView> {
    return this.toView(await this.model.findOne({ userId: { $eq: userId } }).lean<WeekPriorities>());
  }

  async choose(userId: string, dto: ChooseWeekPrioritiesDto): Promise<WeekPrioritiesView> {
    const items = dto.items.map(({ name, taskId }) => ({
      name: name.trim(),
      taskId: taskId ?? null,
      done: false,
    }));
    const saved = await this.model
      .findOneAndUpdate(
        { userId: { $eq: userId } },
        { $set: { chosenOn: dto.today, items } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      )
      .lean<WeekPriorities>();
    return this.toView(saved);
  }

  async setDone(userId: string, id: string, done: boolean): Promise<WeekPrioritiesView> {
    const saved = Types.ObjectId.isValid(id)
      ? await this.model
          .findOneAndUpdate(
            { userId: { $eq: userId }, 'items._id': new Types.ObjectId(id) },
            { $set: { 'items.$.done': done } },
            { returnDocument: 'after' },
          )
          .lean<WeekPriorities>()
      : null;
    if (!saved) throw new NotFoundException('Esta prioridade não está mais na lista.');
    return this.toView(saved);
  }

  /** O nome e a situação vêm da tarefa de agora. Se ela foi apagada, fica o nome de quando foi escolhida. */
  private async toView(stored: WeekPriorities | null): Promise<WeekPrioritiesView> {
    if (!stored) return { chosenOn: null, items: [] };
    const ids = stored.items.flatMap(({ taskId }) => taskId ?? []);
    const found = ids.length ? await this.tasks.find({ ids }) : [];
    const byId = new Map(found.map((task) => [task.id, task]));
    return {
      chosenOn: stored.chosenOn,
      items: stored.items.map((item: WeekPriority) => {
        const task = byId.get(item.taskId ?? '');
        return {
          id: String(item._id),
          name: task?.name ?? item.name,
          taskId: task?.id ?? null,
          done: task ? task.isConcluded === true : item.done,
        };
      }),
    };
  }
}
