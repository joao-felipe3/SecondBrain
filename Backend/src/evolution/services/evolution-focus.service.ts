import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { dayBounds } from '../../journal/rules/journal.util';
import type { DopamineCategoryId } from '../../monitoring/rules/dopamine-sources.util';
import { ContextSignal } from '../../monitoring/schemas/context-signal.schema';
import { EmaCheckin } from '../../monitoring/schemas/ema-checkin.schema';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import { fullWeeksSince, mondayOf, uniqueByStart, type EvolutionPeriod } from '../rules/evolution.util';
import {
  FOCUS_NEEDS,
  energyOf,
  heatOf,
  lengthsOf,
  troublesOf,
  type FocusSession,
  type Span,
} from '../rules/focus.util';

/** Só o que o relógio mediu: o horário de um tempo confirmado depois não é o horário do foco. */
const TIMED_KINDS = ['focus', 'sprint', 'maker'] as const;

export interface EvolutionFocusView {
  period: EvolutionPeriod;
  until: string;
  /** O mínimo de cada gráfico, para a tela dizer quanto falta. */
  needs: typeof FOCUS_NEEDS;
  troubles: ReturnType<typeof troublesOf>;
  /** O que o Guardião viu no computador, nas `weeks` semanas inteiras desde o primeiro sinal. */
  screens: { weeks: number; categories: Array<{ id: DopamineCategoryId; minutes: number }> };
  /** Minutos por semana, em média: faixas do dia por dias da semana. */
  hours: Record<'focus' | 'screens', { weeks: number; slots: number[][] }>;
  lengths: ReturnType<typeof lengthsOf>;
  energy: ReturnType<typeof energyOf>;
}

interface SignalRow {
  dopamineCategory: DopamineCategoryId | null;
  durationSeconds: number;
  occurredAt: Date;
}

/** O que atrapalha e o que favorece o foco da pessoa. */
@Injectable()
export class EvolutionFocusService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    @InjectModel(ContextSignal.name) private readonly signals: Model<ContextSignal>,
    @InjectModel(EmaCheckin.name) private readonly checkins: Model<EmaCheckin>,
    private readonly character: CharacterService,
  ) {}

  async view(
    userId: string,
    period: EvolutionPeriod,
    now: Date = new Date(),
  ): Promise<EvolutionFocusView> {
    const tz = await this.character.tzOf(userId);
    const thisMonday = mondayOf(localDayKey(now, tz));
    const until = addDays(thisMonday, -1);
    const from = addDays(thisMonday, -7 * period);
    const { start, end } = dayBounds(from, until, tz);

    const owner = { userId: { $eq: userId } };
    const timed = { ...owner, kind: { $in: [...TIMED_KINDS] }, actualSeconds: { $gt: 0 } };
    const seen = { ...owner, source: 'os-guardian' as const, durationSeconds: { $gt: 0 } };
    const [firstSession, firstSignal, found, signals, checkins] = await Promise.all([
      this.sessions.findOne(timed).sort({ startedAt: 1 }).select({ startedAt: 1 }).lean(),
      this.signals.findOne(seen).sort({ occurredAt: 1 }).select({ occurredAt: 1 }).lean(),
      this.sessions
        .find({ ...timed, startedAt: { $gte: start, $lt: end } })
        .select({
          plannedSeconds: 1,
          actualSeconds: 1,
          completed: 1,
          switchReason: 1,
          interruptions: 1,
          startedAt: 1,
        })
        .lean<FocusSession[]>(),
      this.signals
        .find({ ...seen, occurredAt: { $gte: start, $lt: end } })
        .select({ dopamineCategory: 1, durationSeconds: 1, occurredAt: 1 })
        .lean<SignalRow[]>(),
      this.checkins
        .find({ ...owner, dayKey: { $gte: from, $lte: until } })
        .select({ dayKey: 1, answers: 1 })
        .lean(),
    ]);
    const sessions = uniqueByStart(found);

    const weeksOf = (first: Date | undefined) =>
      Math.min(period, fullWeeksSince(first ? localDayKey(first, tz) : null, thisMonday));
    /** A média por semana não conta a semana cortada em que tudo começou. */
    const startOf = (weeks: number) => dayBounds(addDays(thisMonday, -7 * weeks), until, tz).start;
    const focusWeeks = weeksOf(firstSession?.startedAt);
    const screenWeeks = weeksOf(firstSignal?.occurredAt);
    const focusSpans = sessions
      .filter(({ startedAt }) => startedAt >= startOf(focusWeeks))
      .map(({ startedAt, actualSeconds }): Span => ({ startedAt, seconds: actualSeconds }));
    const visits = signals.filter(({ occurredAt }) => occurredAt >= startOf(screenWeeks));
    const screenSpans = visits.map(({ occurredAt, durationSeconds }): Span => ({
      startedAt: occurredAt,
      seconds: durationSeconds,
    }));

    const byCategory = new Map<DopamineCategoryId, number>();
    for (const { dopamineCategory: id, durationSeconds } of visits) {
      if (id) byCategory.set(id, (byCategory.get(id) ?? 0) + durationSeconds);
    }
    return {
      period,
      until,
      needs: FOCUS_NEEDS,
      troubles: troublesOf(sessions),
      screens: {
        weeks: screenWeeks,
        categories: [...byCategory]
          .sort(([, a], [, b]) => b - a)
          .map(([id, seconds]) => ({ id, minutes: Math.round(seconds / 60) })),
      },
      hours: {
        focus: { weeks: focusWeeks, slots: heatOf(focusSpans, focusWeeks, tz) },
        screens: { weeks: screenWeeks, slots: heatOf(screenSpans, screenWeeks, tz) },
      },
      lengths: lengthsOf(sessions),
      energy: energyOf(
        checkins.flatMap(({ dayKey, answers }) =>
          typeof answers?.energy === 'number' ? [{ dayKey, energy: answers.energy }] : [],
        ),
        sessions,
        tz,
      ),
    };
  }
}
