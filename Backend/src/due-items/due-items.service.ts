import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { isDayKey } from '../routine/routine.util';
import type { DueItemDto } from './due-items.dto';
import { DUE_LIMITS, DueItem, type DueKind } from './due-item.schema';
import { nextDueOn } from './due-item.util';

export interface DueItemView {
  id: string;
  name: string;
  kind: DueKind;
  dueOn: string;
  everyMonths: number | null;
  noticeDays: number;
  note: string | null;
  doneOn: string | null;
  /** Não repete e já foi resolvido. */
  closed: boolean;
}

@Injectable()
export class DueItemsService {
  constructor(@InjectModel(DueItem.name) private readonly model: Model<DueItem>) {}

  /** Em aberto primeiro, pelo vencimento; no fim, os que não voltam mais, do último resolvido para o primeiro. */
  async list(userId: string): Promise<DueItemView[]> {
    const items = await this.model.find({ userId: { $eq: userId } }).lean<DueItem[]>();
    return items
      .map((item) => this.toView(item))
      .sort((a, b) =>
        a.closed || b.closed
          ? Number(a.closed) - Number(b.closed) || (b.doneOn ?? '').localeCompare(a.doneOn ?? '')
          : a.dueOn.localeCompare(b.dueOn) || a.name.localeCompare(b.name, 'pt-BR'),
      );
  }

  async add(userId: string, dto: DueItemDto): Promise<DueItemView> {
    if ((await this.model.countDocuments({ userId: { $eq: userId } })) >= DUE_LIMITS.items) {
      throw new BadRequestException(`São no máximo ${DUE_LIMITS.items} registros.`);
    }
    const created = await this.model.create({ ...this.fieldsOf(dto), userId });
    return this.toView(created);
  }

  /** Mudar a data reabre o que já estava resolvido e volta a avisar. */
  async update(userId: string, id: string, dto: DueItemDto): Promise<DueItemView> {
    const item = await this.own(userId, id);
    const fields = this.fieldsOf(dto);
    const moved = item.dueOn !== fields.dueOn;
    // a data não mudou: o dia 31 da série continua valendo num mês mais curto
    const dayOfMonth = moved ? fields.dayOfMonth : item.dayOfMonth;
    const reopened = moved || (fields.everyMonths !== null && item.everyMonths === null);
    return this.save(userId, id, {
      ...fields,
      dayOfMonth,
      before: null,
      ...(moved ? { noticed: null } : {}),
      ...(reopened && this.isClosed(item) ? { doneOn: null } : {}),
    });
  }

  /** Pago, renovado, resolvido: vai para o próximo vencimento ou, sem repetição, sai da lista. */
  async done(userId: string, id: string, today: string): Promise<DueItemView> {
    if (!isDayKey(today)) throw new BadRequestException('Este dia não existe no calendário.');
    const item = await this.own(userId, id);
    if (this.isClosed(item)) return this.toView(item);
    const next = nextDueOn(item, today);
    const { dueOn, doneOn, noticed } = item;
    return this.save(userId, id, {
      doneOn: today,
      ...(next ? { dueOn: next, noticed: null } : {}),
      before: { dueOn, doneOn: doneOn ?? null, noticed: noticed ?? null },
    });
  }

  /** Volta ao que era antes do último "resolvido". Depois de uma edição não há mais o que desfazer. */
  async undoDone(userId: string, id: string): Promise<DueItemView> {
    const item = await this.own(userId, id);
    if (!item.before) return this.toView(item);
    const { dueOn, doneOn, noticed } = item.before;
    return this.save(userId, id, {
      dueOn,
      doneOn: doneOn ?? null,
      noticed: noticed ?? null,
      before: null,
    });
  }

  async remove(userId: string, id: string): Promise<{ deleted: boolean }> {
    await this.own(userId, id);
    await this.model.deleteOne({ _id: new Types.ObjectId(id), userId: { $eq: userId } });
    return { deleted: true };
  }

  private fieldsOf(dto: DueItemDto) {
    if (!isDayKey(dto.dueOn)) throw new BadRequestException('Este dia não existe no calendário.');
    return {
      name: dto.name,
      kind: dto.kind,
      dueOn: dto.dueOn,
      everyMonths: dto.everyMonths ?? null,
      dayOfMonth: Number(dto.dueOn.slice(8)),
      noticeDays: dto.noticeDays,
      note: dto.note || null,
    };
  }

  private isClosed = (item: Pick<DueItem, 'everyMonths' | 'doneOn'>): boolean =>
    item.everyMonths === null && item.doneOn !== null;

  private async own(userId: string, id: string): Promise<DueItem> {
    const item = Types.ObjectId.isValid(id)
      ? await this.model
          .findOne({ _id: new Types.ObjectId(id), userId: { $eq: userId } })
          .lean<DueItem>()
      : null;
    if (!item) throw new NotFoundException('Este registro não existe mais.');
    return item;
  }

  private async save(userId: string, id: string, changes: Partial<DueItem>): Promise<DueItemView> {
    const saved = await this.model
      .findOneAndUpdate(
        { _id: new Types.ObjectId(id), userId: { $eq: userId } },
        { $set: changes },
        { returnDocument: 'after' },
      )
      .lean<DueItem>();
    if (!saved) throw new NotFoundException('Este registro não existe mais.');
    return this.toView(saved);
  }

  private toView(item: DueItem): DueItemView {
    return {
      id: String(item._id),
      name: item.name,
      kind: item.kind,
      dueOn: item.dueOn,
      everyMonths: item.everyMonths ?? null,
      noticeDays: item.noticeDays,
      note: item.note ?? null,
      doneOn: item.doneOn ?? null,
      closed: this.isClosed({ everyMonths: item.everyMonths ?? null, doneOn: item.doneOn ?? null }),
    };
  }
}
