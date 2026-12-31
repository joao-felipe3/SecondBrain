import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ProtectedWindow } from './protected-window.schema';

export interface ProtectedWindowStatus {
  active: boolean;
  until: string | null;
  silenceGuardian: boolean;
  muteWorkNotices: boolean;
}

export interface UpsertProtectedWindowInput {
  sourceRefId: string;
  startAt: Date;
  endAt: Date;
  silenceGuardian?: boolean;
  muteWorkNotices?: boolean;
}

/**
 * Consulta read-only de janelas protegidas (Fase 20, Item 26).
 * Guardião e avisos de trabalho consultam apenas `active` e `until`, nunca quem nem o motivo.
 */
@Injectable()
export class ProtectedWindowService {
  constructor(
    @InjectModel(ProtectedWindow.name)
    private readonly model: Model<ProtectedWindow>,
  ) {}

  async isActiveAt(userId: string, now: Date = new Date()): Promise<ProtectedWindowStatus> {
    const activeRows = await this.model
      .find({
        userId: String(userId),
        startAt: { $lte: now },
        endAt: { $gt: now },
      })
      .sort({ endAt: -1 })
      .lean()
      .exec();

    if (activeRows.length === 0) {
      return { active: false, until: null, silenceGuardian: false, muteWorkNotices: false };
    }

    const latestEnd = activeRows[0].endAt;
    return {
      active: true,
      until: new Date(latestEnd).toISOString(),
      silenceGuardian: activeRows.some((r) => r.silenceGuardian !== false),
      muteWorkNotices: activeRows.some((r) => r.muteWorkNotices !== false),
    };
  }

  async upsertWindow(userId: string, input: UpsertProtectedWindowInput): Promise<void> {
    await this.model
      .updateOne(
        { userId: String(userId), sourceRefId: String(input.sourceRefId) },
        {
          $set: {
            startAt: input.startAt,
            endAt: input.endAt,
            silenceGuardian: input.silenceGuardian !== false,
            muteWorkNotices: input.muteWorkNotices !== false,
          },
        },
        { upsert: true },
      )
      .exec();
  }

  async removeBySource(userId: string, sourceRefId: string): Promise<void> {
    await this.model.deleteOne({ userId: String(userId), sourceRefId: String(sourceRefId) }).exec();
  }

  async removeAllForUser(userId: string): Promise<void> {
    await this.model.deleteMany({ userId: String(userId) }).exec();
  }
}
