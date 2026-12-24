import { Readable } from 'node:stream';
import { Injectable } from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { Connection, Model } from 'mongoose';
import { EXPORTED, TASKS } from './data-export.catalog';

type Filter = Record<string, unknown>;

const README =
  'Tudo o que é seu no Second Brain, em texto aberto (JSON). Cada lista de "dados" traz os registros como o app os ' +
  'guarda, e os campos terminados em "Id" apontam para o "id" de outro registro. Os horários estão em UTC. Senhas, ' +
  'chaves e sessões não entram.';

/** Um arquivo só, escrito aos poucos: nada precisa caber inteiro na memória. */
@Injectable()
export class DataExportService {
  constructor(@InjectConnection() private readonly connection: Connection) {}

  stream(userId: string, now = new Date()): Readable {
    return Readable.from(this.write(userId, now));
  }

  private async *write(userId: string, now: Date): AsyncGenerator<string> {
    const header = { app: 'Second Brain', formato: 1, exportadoEm: now.toISOString(), leiame: README };
    yield `${JSON.stringify(header, null, 2).slice(0, -2)},\n  "dados": {`;
    const isHabit = {
      $or: [{ 'recurringRule.frequency': { $exists: true } }, { parentRecurringId: { $ne: null } }],
    };
    const lists: Array<[name: string, collection: string, filter: Filter]> = [
      ['tarefas', TASKS, { $nor: [isHabit] }],
      ['habitos', TASKS, isHabit],
      ...Object.entries(EXPORTED).map(([name, collection]): [string, string, Filter] => [
        name,
        collection,
        {},
      ]),
    ];
    const models = new Map(
      Object.values(this.connection.models).map((model) => [model.collection.name, model]),
    );
    let first = true;
    for (const [name, collection, filter] of lists) {
      yield `${first ? '' : ','}\n    ${JSON.stringify(name)}: [`;
      yield* this.rows(models.get(collection), userId, filter);
      yield ']';
      first = false;
    }
    yield '\n  }\n}\n';
  }

  private async *rows(
    model: Model<unknown> | undefined,
    userId: string,
    filter: Filter,
  ): AsyncGenerator<string> {
    if (!model) return;
    // registro antigo, de antes do campo, não tem dono gravado
    const mine = model.schema.path('userId') ? { userId: { $in: [String(userId), null] } } : {};
    let first = true;
    for await (const row of model
      .find({ $and: [mine, filter] } as Filter)
      .select('-__v -userId')
      .sort({ _id: 1 })
      .lean()
      .cursor()) {
      const { _id, ...rest } = row as Filter;
      yield `${first ? '' : ','}\n      ${JSON.stringify({ id: _id, ...rest })}`;
      first = false;
    }
    if (!first) yield '\n    ';
  }
}
