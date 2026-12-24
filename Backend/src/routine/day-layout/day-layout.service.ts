import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DayLayout, type DayPlacement } from './day-layout.schema';
import type { SaveDayLayoutDto } from './day-layout.dto';

export interface DayLayoutView {
  day: string;
  placements: DayPlacement[];
  resumeAt: number | null;
  /** `null`: este dia nunca foi salvo (diferente de um dia esvaziado). */
  savedAt: string | null;
}

@Injectable()
export class DayLayoutService {
  constructor(@InjectModel(DayLayout.name) private readonly model: Model<DayLayout>) {}

  async get(userId: string, day: string): Promise<DayLayoutView> {
    const row = await this.model
      .findOne({ userId: String(userId), day: String(day) })
      .lean()
      .exec();
    return {
      day,
      placements: (row?.placements ?? []).map(({ taskId, window }) => ({ taskId, window })),
      resumeAt: row?.resumeAt ?? null,
      savedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : null,
    };
  }

  async save(userId: string, dto: SaveDayLayoutDto): Promise<{ day: string }> {
    const { day, placements, resumeAt = null } = dto;
    await this.model
      .updateOne(
        { userId: String(userId), day: String(day) },
        { $set: { placements, resumeAt } },
        { upsert: true },
      )
      .exec();
    return { day };
  }
}
