import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays } from '../../gamification/rules/game-days.util';
import { LIGHT_WEEK_TUNING, type LightWeekPeriod } from '../rules/light-week.util';
import { LightWeek } from '../schemas/light-week.schema';

/** Guarda a escolha da semana leve. Quem decide se ela é sugerida é o painel de carga. */
@Injectable()
export class LightWeekService {
  constructor(@InjectModel(LightWeek.name) private readonly weeks: Model<LightWeek>) {}

  /** A última semana aceita, mesmo já terminada: quem usa confere se ela cobre o dia. */
  async accepted(userId: string): Promise<LightWeekPeriod | null> {
    const last = await this.weeks.findOne({ userId: { $eq: userId }, status: 'accepted' }).lean();
    return last ? { from: last.from, to: last.to, factor: LIGHT_WEEK_TUNING.factor } : null;
  }

  /** A última escolha ainda vale? Até ela terminar, a sugestão não volta. */
  async answered(userId: string, today: string): Promise<boolean> {
    return !!(await this.weeks.exists({ userId: { $eq: userId }, to: { $gte: today } }));
  }

  async choose(userId: string, today: string, status: 'accepted' | 'declined'): Promise<void> {
    const to = addDays(today, LIGHT_WEEK_TUNING.days - 1);
    await this.weeks.updateOne(
      { userId: { $eq: userId } },
      { $set: { status, from: today, to } },
      { upsert: true },
    );
  }

  async end(userId: string): Promise<void> {
    await this.weeks.updateOne(
      { userId: { $eq: userId }, status: 'accepted' },
      { $set: { status: 'ended' } },
    );
  }
}
