import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Absence } from './absence.schema';
import { AbsentDays, mergeSpans, type AbsenceKind, type DaySpan } from './absence.util';

export interface AbsenceView extends DaySpan {
  id: string;
}

/** Só guarda e responde: quem mexe em vida, sequência e telas é `src/absence`. */
@Injectable()
export class AbsenceCalendar {
  constructor(@InjectModel(Absence.name) private readonly model: Model<Absence>) {}

  /** Os períodos que a pessoa marcou, do mais novo para o mais antigo. */
  async list(userId: string): Promise<AbsenceView[]> {
    const rows = await this.model
      .find({ userId: { $eq: userId }, kind: 'away' })
      .sort({ from: -1 })
      .lean();
    return rows.map(({ _id, from, to }) => ({ id: String(_id), from, to }));
  }

  /** Os dias em que nada vence, cobra ou avisa. */
  async away(userId: string): Promise<AbsentDays> {
    return new AbsentDays(await this.list(userId));
  }

  /** Os dias que não tiram vida: a ausência marcada e os dias em que o app nem foi aberto. */
  async excused(userId: string): Promise<AbsentDays> {
    return new AbsentDays(await this.model.find({ userId: { $eq: userId } }).lean());
  }

  /** Acrescenta um período; o que ele toca ou cruza, do mesmo tipo, vira um só. */
  async add(userId: string, span: DaySpan, kind: AbsenceKind): Promise<DaySpan> {
    const rows = await this.model.find({ userId: { $eq: userId }, kind: { $eq: kind } }).lean();
    const merged = mergeSpans([...rows, span]).find(
      ({ from, to }) => from <= span.from && span.to <= to,
    )!;
    const absorbed = rows.filter(({ from, to }) => merged.from <= from && to <= merged.to);
    await this.model.create({ userId, kind, ...merged });
    await this.model.deleteMany({ _id: { $in: absorbed.map(({ _id }) => _id) } });
    return merged;
  }

  async find(userId: string, id: string): Promise<AbsenceView | null> {
    return (await this.list(userId)).find((item) => item.id === id) ?? null;
  }

  async endOn(userId: string, id: string, to: string): Promise<void> {
    await this.model.updateOne({ _id: { $eq: id }, userId: { $eq: userId } }, { $set: { to } });
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.model.deleteOne({ _id: { $eq: id }, userId: { $eq: userId } });
  }
}
