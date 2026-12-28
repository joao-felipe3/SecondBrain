import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ChronicleEntry } from '../chronicles/schemas/chronicle-entry.schema';
import { DomainEventBus, DomainEvents, NoteChangedEvent } from '../shared/events';
import { Note } from './note.schema';
import { blank } from './notes.service';

/** Até a Fase 17B, o pensamento da Descarga guardado como nota ficava nas Crônicas, com o tipo da conversa do Mestre. */
const OLD_NOTES = { kind: 'mentor-note', 'metadata.brainDumpId': { $exists: true } } as const;

/** Leva essas notas para o lugar delas, uma vez. Depois disso, a cada subida, não acha mais nenhuma. */
@Injectable()
export class ChronicleNotesService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ChronicleNotesService.name);

  constructor(
    @InjectModel(ChronicleEntry.name) private readonly entries: Model<ChronicleEntry>,
    @InjectModel(Note.name) private readonly notes: Model<Note>,
    private readonly events: DomainEventBus,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    try {
      const moved = await this.move();
      if (moved) this.logger.log(`${moved} notas passaram das Crônicas para as Notas.`);
    } catch (error) {
      // continuam guardadas onde estavam; a próxima subida tenta de novo
      this.logger.error('As notas das Crônicas não puderam ser movidas agora', error);
    }
  }

  /** Copia primeiro e só então tira das Crônicas: parar no meio não perde nada, e repetir não duplica. */
  async move(): Promise<number> {
    const old = await this.entries.find(OLD_NOTES).lean<ChronicleEntry[]>();
    for (const entry of old) {
      const id = String(entry._id);
      const note = {
        ...blank(entry.userId, new Date(entry.createdAt ?? Date.now())),
        body: entry.body,
        projectId: entry.projectId ?? null,
      };
      await this.notes.updateOne({ _id: id }, { $setOnInsert: note }, { upsert: true });
      await this.entries.deleteOne({ _id: entry._id });
      this.events.publish(DomainEvents.NoteChanged, new NoteChangedEvent(entry.userId, id, false));
    }
    return old.length;
  }
}
