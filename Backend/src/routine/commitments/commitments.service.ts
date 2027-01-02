import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { DayLayoutService } from '../day-layout/day-layout.service';
import { RoutineService, toCommitment, type CommitmentView } from '../routine.service';
import { addDays, isDayKey, sameWindow, type FreeWindow } from '../routine.util';
import {
  dayOfMonth,
  daysOf,
  happensOn,
  nearestDay,
  type CommitmentRepeat,
} from './commitment-repeat.util';
import { Commitment } from './commitment.schema';
import type {
  CommitmentRepeatDto,
  CreateCommitmentDto,
  OccurrenceDto,
  UpdateCommitmentDto,
} from './commitment.dto';

const NOT_FOUND = 'Este compromisso não existe mais.';
/** O calendário pede pouco mais de um mês; o limite só segura um pedido sem fim. */
const MAX_RANGE_DAYS = 400;

type CommitmentFields = Omit<CommitmentView, 'id' | 'startsOn'>;

/** O registro como está guardado: `date` é o primeiro dia da série. */
const fieldsOf = (view: CommitmentView): CommitmentFields => ({
  name: view.name,
  date: view.startsOn,
  startMinute: view.startMinute,
  durationMinutes: view.durationMinutes,
  place: view.place,
  note: view.note,
  noticeMinutes: view.noticeMinutes,
  repeat: view.repeat,
  exceptions: view.exceptions,
});

/**
 * Compromissos com hora (Fase 17B, item 3). Quem desconta deles o tempo livre é o `RoutineService`, e quem avisa, o
 * `CommitmentNoticesService`. Numa série, mexer num dia só tira esse dia dela, e mexer "deste em diante" a corta em duas:
 * o que já passou fica como foi.
 */
@Injectable()
export class CommitmentsService {
  constructor(
    @InjectModel(Commitment.name) private readonly model: Model<Commitment>,
    private readonly routine: RoutineService,
    private readonly layouts: DayLayoutService,
  ) {}

  list(userId: string, from: string, to: string): Promise<CommitmentView[]> {
    this.day(from);
    this.day(to);
    if (to > addDays(from, MAX_RANGE_DAYS)) throw new BadRequestException('O período é longo demais.');
    return this.routine.commitmentsBetween(userId, from, to);
  }

  /** Um registro por compromisso, no dia mais próximo, para a busca do app. */
  async index(userId: string, today: string) {
    this.day(today);
    const rows = await this.model
      .find({ userId: String(userId) })
      .lean()
      .exec();
    return rows
      .map((row) => toCommitment(row))
      .map((item) => ({
        id: item.id,
        name: item.name,
        place: item.place,
        note: item.note,
        startMinute: item.startMinute,
        repeats: Boolean(item.repeat),
        on: nearestDay(fieldsOf(item), today),
      }));
  }

  async create(userId: string, dto: CreateCommitmentDto): Promise<CommitmentView> {
    const fields = this.merge(
      {
        name: dto.name,
        date: dto.date,
        startMinute: dto.startMinute,
        durationMinutes: dto.durationMinutes,
        place: null,
        note: null,
        noticeMinutes: null,
        repeat: null,
        exceptions: [],
      },
      dto,
    );
    return this.keepingLayouts(userId, [fields], () => this.insert(userId, fields));
  }

  async update(
    userId: string,
    id: string,
    dto: UpdateCommitmentDto,
    { on, scope }: OccurrenceDto = {},
  ): Promise<CommitmentView> {
    const before = await this.find(userId, id);
    const series = fieldsOf(before);
    const day = this.occurrence(series, on, scope);
    if (!day) return this.overwrite(userId, id, series, this.merge(series, dto));

    const here = { ...series, date: day };
    if (scope === 'one') {
      // o dia que sai da série não se repete
      const alone = this.merge({ ...here, repeat: null }, { ...dto, repeat: null });
      return this.keepingLayouts(userId, [{ ...here, repeat: null }, alone], async () => {
        const created = await this.insert(userId, alone);
        await this.model.updateOne(this.mine(userId, id), { $addToSet: { exceptions: day } }).exec();
        return created;
      });
    }
    const next = this.merge(here, dto);
    if (this.isFirst(series, day)) return this.overwrite(userId, id, series, next);
    return this.keepingLayouts(userId, [here, next], async () => {
      const created = await this.insert(userId, next);
      await this.endBefore(userId, id, day);
      return created;
    });
  }

  /** `whole`: o registro saiu inteiro, e desfazer é criá-lo de novo. */
  async remove(
    userId: string,
    id: string,
    { on, scope }: OccurrenceDto = {},
  ): Promise<{ deleted: true; whole: boolean }> {
    const series = fieldsOf(await this.find(userId, id));
    const day = this.occurrence(series, on, scope);
    if (day && scope === 'one') {
      return this.keepingLayouts(userId, [{ ...series, date: day, repeat: null }], async () => {
        await this.model.updateOne(this.mine(userId, id), { $addToSet: { exceptions: day } }).exec();
        return { deleted: true, whole: false };
      });
    }
    if (day && !this.isFirst(series, day)) {
      return this.keepingLayouts(userId, [{ ...series, date: day }], async () => {
        await this.endBefore(userId, id, day);
        return { deleted: true, whole: false };
      });
    }
    return this.keepingLayouts(userId, [series], async () => {
      await this.model.deleteOne(this.mine(userId, id)).exec();
      return { deleted: true, whole: true };
    });
  }

  /** O dia da série em que se mexeu, ou `null` quando a mudança é no registro inteiro. */
  private occurrence(series: CommitmentFields, on?: string, scope?: string): string | null {
    if (!scope || !series.repeat) return null;
    if (!on) throw new BadRequestException('Diga em que dia da série.');
    this.day(on);
    if (!happensOn(series, on)) throw new NotFoundException(NOT_FOUND);
    return on;
  }

  /** Nada da série acontece antes deste dia. */
  private isFirst(series: CommitmentFields, day: string): boolean {
    return day === series.date || !daysOf(series, series.date, addDays(day, -1)).length;
  }

  private merge(before: CommitmentFields, dto: UpdateCommitmentDto): CommitmentFields {
    const date = dto.date ?? before.date;
    this.day(date);
    const next = {
      name: dto.name ?? before.name,
      date,
      startMinute: dto.startMinute ?? before.startMinute,
      durationMinutes: dto.durationMinutes ?? before.durationMinutes,
      // `null` tira; sem o campo, fica como estava
      place: dto.place === undefined ? before.place : dto.place,
      note: dto.note === undefined ? before.note : dto.note,
      noticeMinutes: dto.noticeMinutes === undefined ? before.noticeMinutes : dto.noticeMinutes,
      repeat: this.repeatOf(before, date, dto.repeat),
    };
    const exceptions = dto.exceptions ?? before.exceptions;
    exceptions.forEach((day) => this.day(day));
    return {
      ...next,
      exceptions: next.repeat ? [...new Set(exceptions)].filter((day) => day >= date).sort() : [],
    };
  }

  private repeatOf(
    before: CommitmentFields,
    date: string,
    asked: CommitmentRepeatDto | null | undefined,
  ): CommitmentRepeat | null {
    const wanted = asked === undefined ? before.repeat : asked;
    if (!wanted) return null;
    const until = wanted.until ?? null;
    if (until) {
      this.day(until);
      if (until < date) throw new BadRequestException('A repetição não pode acabar antes de começar.');
    }
    // no mesmo dia e com a mesma regra, a série continua lembrando de onde veio (o dia 31 num mês curto)
    const same = before.date === date && before.repeat?.unit === wanted.unit;
    const day = asked?.day ?? (same ? before.repeat!.day : dayOfMonth(date));
    return { unit: wanted.unit, every: wanted.every, day, until };
  }

  private async insert(userId: string, fields: CommitmentFields): Promise<CommitmentView> {
    return toCommitment((await this.model.create({ userId: String(userId), ...fields })).toObject());
  }

  private overwrite(
    userId: string,
    id: string,
    before: CommitmentFields,
    next: CommitmentFields,
  ): Promise<CommitmentView> {
    return this.keepingLayouts(userId, [before, next], async () => {
      const saved = await this.model
        .findOneAndUpdate(this.mine(userId, id), { $set: next }, { returnDocument: 'after' })
        .lean()
        .exec();
      if (!saved) throw new NotFoundException(NOT_FOUND);
      return toCommitment(saved);
    });
  }

  private async endBefore(userId: string, id: string, day: string): Promise<void> {
    await this.model
      .updateOne(this.mine(userId, id), { $set: { 'repeat.until': addDays(day, -1) } })
      .exec();
  }

  /** Os dias cuja distribuição a mudança pode mexer: numa série, só os que já têm missões, de ontem em diante. */
  private async touchedDays(
    userId: string,
    items: Array<Pick<CommitmentFields, 'date' | 'repeat'>>,
  ): Promise<string[]> {
    // o que passa da meia-noite também mexe no dia seguinte
    const days = items.flatMap(({ date }) => [date, addDays(date, 1)]);
    const series = items.filter(({ repeat }) => repeat);
    if (series.length) {
      const yesterday = new Date(Date.now() - 86_400_000).toISOString().slice(0, 10);
      const first = series.map(({ date }) => date).sort()[0];
      days.push(...(await this.layouts.daysFrom(userId, first > yesterday ? first : yesterday)));
    }
    return [...new Set(days)];
  }

  /**
   * A distribuição do dia guarda a posição da janela, e um compromisso parte uma janela em duas. Depois da mudança, cada
   * missão fica na janela que cobre a maior parte da que ela ocupava.
   */
  private async keepingLayouts<T>(
    userId: string,
    items: Array<Pick<CommitmentFields, 'date' | 'repeat'>>,
    change: () => Promise<T>,
  ): Promise<T> {
    const windowsOf = async (day: string) => (await this.routine.budget(userId, day)).windows;
    const before = await Promise.all(
      (await this.touchedDays(userId, items)).map(async (day) => ({
        layout: await this.layouts.get(userId, day),
        windows: await windowsOf(day),
      })),
    );
    const result = await change();
    for (const { layout, windows } of before) {
      if (!layout.placements.length) continue;
      const now: FreeWindow[] = await windowsOf(layout.day);
      const placements = layout.placements.flatMap(({ taskId, window }) => {
        const index = windows[window] ? sameWindow(windows[window], now) : -1;
        return index < 0 ? [] : [{ taskId, window: index }];
      });
      if (JSON.stringify(placements) === JSON.stringify(layout.placements)) continue;
      await this.layouts.save(userId, { day: layout.day, placements, resumeAt: layout.resumeAt });
    }
    return result;
  }

  private async find(userId: string, id: string): Promise<CommitmentView> {
    const row = await this.model.findOne(this.mine(userId, id)).lean().exec();
    if (!row) throw new NotFoundException(NOT_FOUND);
    return toCommitment(row);
  }

  private mine(userId: string, id: string) {
    if (!isValidObjectId(id)) throw new NotFoundException(NOT_FOUND);
    return { _id: String(id), userId: String(userId) };
  }

  private day(date: string): void {
    if (!isDayKey(date)) throw new BadRequestException('O dia precisa ser AAAA-MM-DD.');
  }
}
