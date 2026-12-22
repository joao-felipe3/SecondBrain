import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type { GuardianFocusDto } from '../dto/guardian.dto';
import { GuardianFocus, type FocusPhase } from '../schemas/guardian-focus.schema';

export interface GuardianFocusView {
  phase: FocusPhase;
  /** ms desde 1970, como as janelas da sincronização. */
  endsAt: number;
  taskName: string | null;
}

/** Maior que qualquer sessão do app: um relógio errado não cria um bloqueio sem fim. */
const MAX_PHASE_MS = 3 * 60 * 60_000;

@Injectable()
export class GuardianFocusService {
  constructor(@InjectModel(GuardianFocus.name) private readonly model: Model<GuardianFocus>) {}

  /** O cronômetro começou, pausou ou acabou. Sem fase, o aviso anterior é apagado. */
  async announce(
    userId: string,
    dto: GuardianFocusDto,
    now: Date = new Date(),
  ): Promise<GuardianFocusView | null> {
    const owner = String(userId);
    const asked = dto.endsAt ? new Date(dto.endsAt).getTime() : 0;
    if (!dto.phase || asked <= now.getTime()) {
      await this.model.deleteOne({ userId: owner }).exec();
      return null;
    }
    const endsAt = Math.min(asked, now.getTime() + MAX_PHASE_MS);
    const taskName = dto.taskName?.trim() || null;
    await this.model
      .updateOne(
        { userId: owner },
        { $set: { phase: dto.phase, endsAt: new Date(endsAt), taskName } },
        { upsert: true },
      )
      .exec();
    return { phase: dto.phase, endsAt, taskName };
  }

  async current(userId: string, now: Date = new Date()): Promise<GuardianFocusView | null> {
    const saved = await this.model
      .findOne({ userId: String(userId), endsAt: { $gt: now } })
      .lean()
      .exec();
    if (!saved) return null;
    return {
      phase: saved.phase,
      endsAt: new Date(saved.endsAt).getTime(),
      taskName: saved.taskName ?? null,
    };
  }
}
