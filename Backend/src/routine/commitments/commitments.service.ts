import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { isValidObjectId, Model } from 'mongoose';
import { DayLayoutService } from '../day-layout/day-layout.service';
import { RoutineService, toCommitment, type CommitmentView } from '../routine.service';
import { addDays, isDayKey, sameWindow, type FreeWindow } from '../routine.util';
import { Commitment } from './commitment.schema';
import type { CreateCommitmentDto, UpdateCommitmentDto } from './commitment.dto';

const NOT_FOUND = 'Este compromisso não existe mais.';

/** Compromissos com hora (Fase 17B, item 3). Quem desconta deles o tempo livre é o `RoutineService`. */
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
    return this.routine.commitmentsBetween(userId, from, to);
  }

  async create(userId: string, dto: CreateCommitmentDto): Promise<CommitmentView> {
    const { name, date, startMinute, durationMinutes } = dto;
    this.day(date);
    return this.keepingLayouts(userId, [date], async () =>
      toCommitment(
        (
          await this.model.create({ userId: String(userId), name, date, startMinute, durationMinutes })
        ).toObject(),
      ),
    );
  }

  async update(userId: string, id: string, dto: UpdateCommitmentDto): Promise<CommitmentView> {
    const before = await this.find(userId, id);
    const next = {
      name: dto.name ?? before.name,
      date: dto.date ?? before.date,
      startMinute: dto.startMinute ?? before.startMinute,
      durationMinutes: dto.durationMinutes ?? before.durationMinutes,
    };
    this.day(next.date);
    return this.keepingLayouts(userId, [before.date, next.date], async () => {
      const saved = await this.model
        .findOneAndUpdate(this.mine(userId, id), { $set: next }, { returnDocument: 'after' })
        .lean()
        .exec();
      if (!saved) throw new NotFoundException(NOT_FOUND);
      return toCommitment(saved);
    });
  }

  async remove(userId: string, id: string): Promise<{ deleted: true }> {
    const { date } = await this.find(userId, id);
    return this.keepingLayouts(userId, [date], async () => {
      await this.model.deleteOne(this.mine(userId, id)).exec();
      return { deleted: true };
    });
  }

  /**
   * A distribuição do dia guarda a posição da janela, e um compromisso parte uma janela em duas. Depois da mudança, cada
   * missão fica na janela que cobre a maior parte da que ela ocupava.
   */
  private async keepingLayouts<T>(
    userId: string,
    dates: string[],
    change: () => Promise<T>,
  ): Promise<T> {
    // o que passa da meia-noite também mexe no dia seguinte
    const days = [...new Set(dates.flatMap((date) => [date, addDays(date, 1)]))];
    const windowsOf = async (day: string) => (await this.routine.budget(userId, day)).windows;
    const before = await Promise.all(
      days.map(async (day) => ({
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
