import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { BrainDumpChangedEvent, DomainEventBus, DomainEvents } from '../../shared/events';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { BrainDumpItem } from '../schemas/brain-dump-item.schema';

export interface SomedayItem {
  id: string;
  /** `thought`: veio da Descarga e ainda não é tarefa. */
  kind: 'thought' | 'task';
  name: string;
  projectId: string | null;
  /** Dia local (AAAA-MM-DD) em que foi guardado. */
  since: string | null;
}

interface ThoughtRow {
  _id: unknown;
  text: string;
  convertedAt?: Date | null;
  createdAt?: Date;
}

/**
 * "Um dia" (Fase 17B, item 20): a lista única do que foi guardado para depois. Junta o que o banco separa em três: os
 * pensamentos guardados da Descarga (`archived`) e as tarefas `parked` ("Encerrar o dia") e `archived`. Os valores antigos
 * continuam como estão, então nada precisou mudar de lugar.
 */
@Injectable()
export class SomedayService {
  constructor(
    @InjectModel(BrainDumpItem.name) private readonly thoughts: Model<BrainDumpItem>,
    private readonly tasks: TaskRepository,
    private readonly character: CharacterService,
    private readonly events: DomainEventBus,
  ) {}

  /** Do mais novo para o mais antigo; o que não tem dia fica no fim. */
  async list(userId: string): Promise<{ items: SomedayItem[] }> {
    const [tz, thoughts, tasks] = await Promise.all([
      this.character.tzOf(userId),
      this.thoughts
        .find({ userId: { $eq: userId }, status: 'archived' })
        .select({ text: 1, convertedAt: 1, createdAt: 1 })
        .lean<ThoughtRow[]>(),
      this.tasks.find({ shelved: true, concluded: false }),
    ]);
    const items: SomedayItem[] = [
      ...thoughts.map(({ _id, text, convertedAt, createdAt }): SomedayItem => {
        const kept = convertedAt ?? createdAt;
        return {
          id: String(_id),
          kind: 'thought',
          name: text,
          projectId: null,
          since: kept ? localDayKey(kept, tz) : null,
        };
      }),
      ...tasks.map((task): SomedayItem => ({
        id: task.id,
        kind: 'task',
        name: task.name,
        projectId: task.project ?? null,
        since: task.shelvedDay ?? null,
      })),
    ];
    return { items: items.sort((a, b) => (b.since ?? '').localeCompare(a.since ?? '')) };
  }

  /** Um pensamento guardado volta para a Entrada. (A tarefa volta por `/task-archive/:id/restore`.) */
  async returnThought(userId: string, id: string): Promise<{ id: string }> {
    const back = Types.ObjectId.isValid(id)
      ? await this.thoughts
          .findOneAndUpdate(
            { _id: new Types.ObjectId(id), userId: { $eq: userId }, status: 'archived' },
            {
              $set: {
                status: 'inbox',
                convertedToType: null,
                convertedToId: null,
                convertedAt: null,
              },
            },
          )
          .lean()
      : null;
    if (!back) throw new NotFoundException('Este pensamento não está mais em “Um dia”.');
    this.events.publish(DomainEvents.BrainDumpChanged, new BrainDumpChangedEvent(userId, id, false));
    return { id };
  }
}
