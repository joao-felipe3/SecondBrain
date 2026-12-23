import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { AVOIDANCE_WAYS, type Way } from '../rules/debrief.util';
import { startHelpView, type StartHelpChoice, type StartHelpView } from '../rules/start-help.util';
import { StartHelp } from '../schemas/start-help.schema';

export type StartHelpItem = StartHelpView & { taskId: string };

/** Ajuda para começar uma tarefa que vem sendo adiada (item 18). */
@Injectable()
export class StartHelpService {
  constructor(
    @InjectModel(StartHelp.name) private readonly helps: Model<StartHelp>,
    private readonly tasks: TaskRepository,
  ) {}

  /** As tarefas do mural que mostram a ajuda: uma leitura só, em vez de uma por folha. */
  async list(userId: string): Promise<StartHelpItem[]> {
    const open = await this.tasks.find({ concluded: false, shelved: false });
    const stuck = open.filter((task) => startHelpView(task, null).status === 'offer');
    if (!stuck.length) return [];
    const helps = await this.helps
      .find({ userId: { $eq: userId }, taskId: { $in: stuck.map((task) => task.id) } })
      .sort({ chosenAt: 1, _id: 1 })
      .lean();
    // em ordem de data: a última escolha de cada tarefa é a que fica
    const last = new Map(helps.map((help) => [help.taskId, help]));
    return stuck
      .map((task) => ({ taskId: task.id, ...startHelpView(task, last.get(task.id) ?? null) }))
      .filter((item) => item.status !== 'hidden');
  }

  async choose(
    userId: string,
    taskId: string,
    choice: StartHelpChoice,
    now: Date = new Date(),
  ): Promise<StartHelpView> {
    const { view, last, postponeCount } = await this.read(userId, taskId);
    if (view.status === 'hidden') throw new ConflictException('Esta tarefa não está pedindo ajuda.');
    const answer = choice === 'helped' || choice === 'not-helped';
    if (answer && view.status !== 'asking') {
      throw new ConflictException('Escolha primeiro um jeito de começar.');
    }
    if (answer)
      await this.helps.updateOne({ _id: last!._id }, { $set: { helped: choice === 'helped' } });
    else {
      // só um valor da lista fixa vai para o banco; `not-now` não está nela e dispensa a ajuda
      const way: Way | null = AVOIDANCE_WAYS.find((known) => known === choice) ?? null;
      // trocar de ideia antes de responder substitui a escolha; o que já teve resposta fica guardado
      const pending = view.status === 'asking' ? last!._id : null;
      const next = { way, helped: null, postponeCount, chosenAt: now };
      if (pending) await this.helps.updateOne({ _id: pending }, { $set: next });
      else await this.helps.create({ userId, taskId, ...next });
    }
    return (await this.read(userId, taskId)).view;
  }

  private async read(userId: string, taskId: string) {
    const [task, last] = await Promise.all([
      this.tasks.findById(taskId),
      this.helps
        .findOne({ userId: { $eq: userId }, taskId: { $eq: taskId } })
        .sort({ chosenAt: -1, _id: -1 })
        .lean(),
    ]);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    return { view: startHelpView(task, last), last, postponeCount: task.postponeCount ?? 0 };
  }
}
