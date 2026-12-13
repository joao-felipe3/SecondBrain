import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { EnergyReaderService } from '../../gamification/services/energy-reader.service';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { computeEmaCorrelations, dayPartOf } from '../rules/ema-correlation.util';
import { ContextSignal } from '../schemas/context-signal.schema';
import { EmaCheckin, type EmaDimension } from '../schemas/ema-checkin.schema';
import { IfThenRulesService } from './if-then-rules.service';

@Injectable()
export class EmaService {
  constructor(
    @InjectModel(EmaCheckin.name)
    private readonly emaModel: Model<EmaCheckin>,
    @InjectModel(ContextSignal.name)
    private readonly signalModel: Model<ContextSignal>,
    @InjectModel(PomodoroSession.name)
    private readonly sessionModel: Model<PomodoroSession>,
    private readonly energy: EnergyReaderService,
    @Optional() private readonly ifThen?: IfThenRulesService,
  ) {}

  async recordCheckin(
    userId: string = DEFAULT_USER_ID,
    input: {
      answers: Partial<Record<EmaDimension, number>>;
      tzOffsetMinutes?: number;
      now?: Date;
    },
  ) {
    const now = input.now ?? new Date();
    const tzOffset = normalizeTzOffset(input.tzOffsetMinutes);
    const dayKey = localDayKey(now, tzOffset);
    const dayPart = dayPartOf(now, tzOffset);

    const cleanAnswers: Partial<Record<EmaDimension, number>> = {};
    (['energy', 'mood', 'anxiety', 'clarity'] as EmaDimension[]).forEach((k) => {
      const val = input.answers?.[k];
      if (typeof val === 'number' && Number.isFinite(val)) {
        cleanAnswers[k] = Math.max(1, Math.min(5, Math.round(val)));
      }
    });

    const created = await this.emaModel.create({
      userId,
      answers: cleanAnswers,
      dayKey,
      dayPart,
      occurredAt: now,
    });

    if (typeof cleanAnswers.energy === 'number') {
      const level0to100 = Math.max(0, Math.min(100, Math.round((cleanAnswers.energy - 1) * 25)));
      await this.energy.recordManual(userId, level0to100, now).catch(() => undefined);
    }

    const lowCandidates = [cleanAnswers.energy, cleanAnswers.mood].filter(
      (v): v is number => typeof v === 'number',
    );
    if (lowCandidates.length && Math.min(...lowCandidates) <= 2) {
      await this.ifThen
        ?.evaluateTrigger(userId, 'low-checkin', { rating: Math.min(...lowCandidates) })
        .catch(() => undefined);
    }

    return created.toObject();
  }

  async getSummary(userId: string = DEFAULT_USER_ID, days = 30, tzOffsetMinutes?: number) {
    const safeDays = Math.min(90, Math.max(1, Number(days) || 30));
    const since = new Date(Date.now() - safeDays * 86_400_000);

    const [checkins, sessions, signals] = await Promise.all([
      this.emaModel
        .find({ userId, occurredAt: { $gte: since } })
        .sort({ occurredAt: -1 })
        .lean()
        .exec(),
      this.sessionModel
        .find({
          userId,
          kind: { $in: ['focus', 'maker', 'sprint'] },
          endedAt: { $gte: since },
        })
        .select({ kind: 1, completed: 1, actualSeconds: 1, endedAt: 1 })
        .lean()
        .exec(),
      this.signalModel
        .find({ userId, occurredAt: { $gte: since } })
        .select({ classification: 1, dayKey: 1, occurredAt: 1 })
        .lean()
        .exec(),
    ]);

    const correlations = computeEmaCorrelations({
      checkins,
      sessions,
      signals,
      tzOffsetMinutes,
    });

    return {
      ...correlations,
      recentCheckins: checkins.slice(0, 10),
    };
  }
}
