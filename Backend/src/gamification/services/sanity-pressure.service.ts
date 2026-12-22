import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PomodoroSession } from '../../pomodoro/pomodoro-session.schema';
import type { LoggedSession } from '../../shared/events';
import { gameStatus } from '../rules/character-snapshot.util';
import { normalizeTzOffset } from '../rules/game-days.util';
import {
  FOCUS_KINDS,
  PRESSURE_TUNING,
  focusStretch,
  longFocusSteps,
  stressPeriod,
  type StoredStress,
  type StressLevel,
} from '../rules/sanity-pressure.util';
import { CharacterService } from './character.service';
import { GameLedgerService } from './game-ledger.service';

const HOUR = 3_600_000;

/** O que pesa na Sanidade além de prazos e interrupções (Fase 14, item 13). Toda perda passa por `drainSanity`. */
@Injectable()
export class SanityPressureService {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
  ) {}

  /** Foco longo sem pausa: cobra só as etapas que esta sessão alcançou. Devolve quanto saiu. */
  async onFocusLogged(userId: string, session: LoggedSession, now: Date = new Date()): Promise<number> {
    if (!(FOCUS_KINDS as readonly string[]).includes(session.kind)) return 0;
    // no reprocessamento o evento volta do Mongo, e a data pode vir como texto
    const endedAt = new Date(session.endedAt);
    const maxAge = PRESSURE_TUNING.maxAgeHours * HOUR;
    if (now.getTime() - endedAt.getTime() > maxAge) return 0;

    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return 0;
    const recent = await this.sessions
      .find({
        userId: String(userId),
        kind: { $in: [...FOCUS_KINDS] },
        startedAt: { $gte: new Date(endedAt.getTime() - maxAge), $lte: new Date(session.startedAt) },
      })
      .select({ kind: 1, startedAt: 1, endedAt: 1, actualSeconds: 1 })
      .lean();
    const stretch = focusStretch(recent);
    if (!stretch) return 0;

    const limit = Number(settings.longFocusMinutes ?? 90);
    let drained = 0;
    const reached = longFocusSteps(stretch.minutes, limit);
    for (let step = longFocusSteps(stretch.minutesBefore, limit) + 1; step <= reached; step += 1) {
      drained += await this.character.drainSanity(userId, PRESSURE_TUNING.longFocusDrain, {
        source: 'app',
        cause: 'long-focus',
        causeKey: `long-focus:${stretch.startedAt.toISOString()}:${step}`,
      });
    }
    return drained;
  }

  /** Check-in opcional de estresse, um por período do dia: pressão alta pesa, calma ajuda. */
  async stressCheckIn(userId: string, level: StressLevel, now: Date = new Date()) {
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') {
      throw new BadRequestException('O jogo está pausado ou desligado.');
    }
    const state = await this.ledger.getState(userId);
    const { key, nextHour } = stressPeriod(now, normalizeTzOffset(state.tzOffsetMinutes));
    const last = state.extra?.stress as StoredStress | undefined;
    if (last?.period === key) {
      throw new BadRequestException(`Você já respondeu. Dá para responder de novo às ${nextHour}h.`);
    }
    const stress: StoredStress = { period: key, level, at: now.toISOString() };
    await this.ledger.setExtra(userId, { stress });
    const origin = { source: 'manual', cause: 'stress', causeKey: `stress:${key}` } as const;
    if (level === 'high') {
      await this.character.drainSanity(userId, PRESSURE_TUNING.stressDrain, origin);
    } else if (level === 'calm') {
      await this.character.restoreSanity(userId, PRESSURE_TUNING.calmRestore, origin);
    }
    return this.character.snapshot(userId, {}, now);
  }
}
