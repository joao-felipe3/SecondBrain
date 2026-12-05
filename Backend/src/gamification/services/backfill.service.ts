import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { TaskDocument } from '../../tasks/schemas/task.schema';
import { GameEventsListener } from '../listeners/game-events.listener';
import { CharacterService } from './character.service';

export interface BackfillResult {
  /** Tarefas concluídas encontradas. */
  found: number;
  /** Lançamentos novos (as que já estavam no razão ficam como estão). */
  created: number;
}

/**
 * Migração retroativa (opcional, roda quando o usuário pede): lança o XP das tarefas já concluídas antes da Fase 6.
 * Usa a mesma chave do evento ao vivo (`task.completed:<id>`), então rodar de novo, ou depois de concluir mais
 * tarefas, nunca duplica. Ocorrências de hábito puladas não contam.
 */
@Injectable()
export class GameBackfillService {
  constructor(
    @InjectModel('Task') private readonly tasks: Model<TaskDocument>,
    private readonly listener: GameEventsListener,
    private readonly character: CharacterService,
  ) {}

  async backfillCompletedTasks(userId: string): Promise<BackfillResult> {
    if ((await this.character.status(userId)) !== 'active') {
      throw new BadRequestException('A gamificação está pausada ou desligada.');
    }
    const done = await this.tasks
      .find({ isConcluded: true, recurringState: { $ne: 'skipped' } })
      .select({
        _id: 1,
        difficult: 1,
        priority: 1,
        pomodorosPlanned: 1,
        pomodorosDid: 1,
        milestoneId: 1,
        waveId: 1,
        statusUpdatedAt: 1,
        createdAt: 1,
      })
      .sort({ statusUpdatedAt: 1, _id: 1 })
      .lean();

    let created = 0;
    for (const task of done as unknown as Array<Record<string, unknown>>) {
      const when = (task.statusUpdatedAt ?? task.createdAt ?? Date.now()) as string | number | Date;
      const completedAt = new Date(when);
      if (await this.listener.grantTask(userId, task, completedAt, { backfill: true })) created += 1;
    }
    return { found: done.length, created };
  }
}
