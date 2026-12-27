import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { AdventureService } from '../adventure/services/adventure.service';
import { gameStatus } from '../gamification/rules/character-snapshot.util';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { FOCUS_KINDS, PRESSURE_TUNING } from '../gamification/rules/sanity-pressure.util';
import { VitalEvent } from '../gamification/schemas/vital-event.schema';
import { CharacterService } from '../gamification/services/character.service';
import { EnergyReaderService } from '../gamification/services/energy-reader.service';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { InterventionLog } from '../monitoring/schemas/intervention-log.schema';
import { InterventionEngineService } from '../monitoring/services/intervention-engine.service';
import { PomodoroSession } from '../pomodoro/pomodoro-session.schema';
import type { BreakAnswer } from './recovery.dto';
import {
  RECOVERY_QUESTS,
  RECOVERY_TUNING,
  questFinished,
  rewardWindow,
  type RecoveryQuestId,
  type StoredRecovery,
} from './recovery.util';
import {
  RHYTHM_TUNING,
  focusStretches,
  learnRhythm,
  type Rhythm,
  type RhythmSession,
} from './ultradian.util';

const DAY = 86_400_000;

/** A pausa sugerida na sequência de foco atual. */
interface StoredBreak {
  stretch: string;
  status: 'asked' | 'bypassed' | 'taken';
}

/** Quests de Recuperação e a pausa por volta de 80 min de foco (Fase 14, itens 20 a 26). */
@Injectable()
export class RecoveryService {
  constructor(
    private readonly character: CharacterService,
    private readonly ledger: GameLedgerService,
    private readonly energy: EnergyReaderService,
    private readonly interventions: InterventionEngineService,
    private readonly adventure: AdventureService,
    @InjectModel(InterventionLog.name) private readonly logs: Model<InterventionLog>,
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    @InjectModel(VitalEvent.name) private readonly vitalEvents: Model<VitalEvent>,
  ) {}

  async view(userId: string, now: Date = new Date()) {
    const [state, settings, rhythm] = await Promise.all([
      this.ledger.getState(userId),
      this.character.settingsOf(userId),
      this.rhythm(userId, now),
    ]);
    const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
    return {
      active: gameStatus(settings) === 'active',
      quests: RECOVERY_QUESTS,
      rewards: rewardWindow(state.extra?.recovery as StoredRecovery | undefined, today, now),
      rhythm,
    };
  }

  /** Terminou uma quest. Sem prêmio disponível ela ainda vale como descanso, só não mexe em nada. */
  async complete(userId: string, quest: RecoveryQuestId, seconds: number, now: Date = new Date()) {
    if (!questFinished(quest, seconds)) {
      throw new BadRequestException('A quest ainda não chegou ao fim.');
    }
    const claimed = await this.claim(userId, now);
    const gained = { sanity: 0, energy: 0, xp: 0, herbs: 0 };
    if (claimed) {
      const { sanity, energy } = RECOVERY_QUESTS[quest];
      const key = `recovery:${userId}:${now.toISOString()}`;
      gained.sanity = await this.character.restoreSanity(userId, sanity, {
        source: 'manual',
        cause: 'recovery',
        causeKey: key,
      });
      // só devolve o que as missões de hoje gastaram
      gained.energy = await this.ledger.enqueue(userId, () =>
        this.energy.spend(userId, -energy, 'recovery', now),
      );
      gained.xp = await this.grantXp(userId, RECOVERY_TUNING.questXp, key, 'Quest de Recuperação', now);
      gained.herbs = await this.adventure.gainHerbs(userId, RECOVERY_TUNING.questHerbs).catch(() => 0);
    }
    const [view, character] = await Promise.all([
      this.view(userId, now),
      this.character.snapshot(userId, {}, now),
    ]);
    return { rewarded: claimed, gained, rewards: view.rewards, character };
  }

  /** Quando sugerir a pausa: o valor fixado pela pessoa ou o aprendido com as sequências dela. */
  async rhythm(userId: string, now: Date = new Date()): Promise<Rhythm> {
    const settings = await this.character.settingsOf(userId);
    const since = new Date(now.getTime() - RHYTHM_TUNING.historyDays * DAY);
    const owner = String(userId);
    const [sessions, stress] = await Promise.all([
      this.sessions
        .find({ userId: owner, kind: { $in: [...FOCUS_KINDS] }, startedAt: { $gte: since } })
        .sort({ startedAt: -1 })
        .limit(1000)
        .select({
          kind: 1,
          startedAt: 1,
          endedAt: 1,
          actualSeconds: 1,
          completed: 1,
          switchReason: 1,
          interruptions: 1,
        })
        .lean<RhythmSession[]>(),
      this.vitalEvents
        .find({ userId: owner, cause: 'stress', delta: { $lt: 0 }, occurredAt: { $gte: since } })
        .select({ occurredAt: 1 })
        .lean<{ occurredAt: Date }[]>(),
    ]);
    const learned = learnRhythm(
      focusStretches(sessions),
      stress.map((s) => s.occurredAt),
    );
    const fixed = Number(settings.ultradianBreakMinutes ?? 0);
    return fixed
      ? { ...learned, minutes: Math.max(RHYTHM_TUNING.minMinutes, fixed), source: 'fixed' }
      : learned;
  }

  /**
   * O foco chegou ao limite: cria o aviso, uma vez por sequência. Devolve se há o que mostrar. A tela e o servidor
   * podem perceber na mesma hora, então cada um espera a sua vez.
   */
  breakDue(userId: string, stretch: string): Promise<{ show: boolean }> {
    return this.ledger.enqueue(userId, () => this.askBreak(userId, stretch));
  }

  private async askBreak(userId: string, stretch: string): Promise<{ show: boolean }> {
    const settings = await this.character.settingsOf(userId);
    if (
      gameStatus(settings) !== 'active' ||
      settings.ultradianBreakEnabled === false ||
      settings.silenceNotifications === true
    ) {
      return { show: false };
    }
    const stored = await this.storedBreak(userId, stretch);
    if (stored && stored.status !== 'asked') return { show: false };
    const open = await this.interventions.createIntervention({
      userId,
      origin: 'vitals',
      triggerType: 'ultradian-break',
      actionType: 'suggest-break',
      title: 'O portal fecha em 5 minutos',
      message: 'Você está em foco há um bom tempo. Bom momento para respirar: o bloco continua depois.',
      chosenAt: new Date(),
    });
    // o adiamento venceu: volta para a tela
    if (open.triggerType === 'ultradian-break' && open.status === 'snoozed') {
      await this.interventions.reopen(open);
    }
    if (!stored) await this.ledger.setExtra(userId, { ultradian: { stretch, status: 'asked' } });
    return { show: true };
  }

  /** Pausar, adiar ou deixar passar: nada disso custa. `over`: a sequência acabou antes da resposta. */
  async breakAnswer(userId: string, stretch: string, answer: BreakAnswer, now: Date = new Date()) {
    if (answer === 'snooze') {
      const snoozedUntil = new Date(now.getTime() + RECOVERY_TUNING.snoozeMinutes * 60_000);
      await this.closeBreak(userId, { status: 'snoozed', snoozedUntil });
      return { minutes: RECOVERY_TUNING.snoozeMinutes };
    }
    const status = { pause: 'accepted', bypass: 'bypassed', over: 'dismissed' } as const;
    await this.closeBreak(userId, { status: status[answer], snoozedUntil: null });
    if (answer === 'bypass') {
      await this.ledger.setExtra(userId, { ultradian: { stretch, status: 'bypassed' } });
    }
    return { minutes: 0 };
  }

  /** A pausa sugerida aconteceu de verdade: 3 min ou mais. Premia uma vez por sequência. */
  async breakTaken(userId: string, stretch: string, seconds: number, now: Date = new Date()) {
    const stored = await this.storedBreak(userId, stretch);
    const settings = await this.character.settingsOf(userId);
    const valid =
      stored?.status === 'asked' &&
      seconds >= PRESSURE_TUNING.breakMinutes * 60 &&
      gameStatus(settings) === 'active';
    if (!valid) return { rewarded: false, gained: { sanity: 0, xp: 0 }, character: null };
    await this.ledger.setExtra(userId, { ultradian: { stretch, status: 'taken' } });
    await this.closeBreak(userId, { status: 'accepted', snoozedUntil: null });
    const key = `ultradian-break:${userId}:${stretch}`;
    const sanity = await this.character.restoreSanity(userId, RECOVERY_TUNING.breakSanity, {
      source: 'app',
      cause: 'break',
      causeKey: key,
    });
    const xp = await this.grantXp(userId, RECOVERY_TUNING.breakXp, key, 'Pausa respeitada', now);
    const character = await this.character.snapshot(userId, {}, now);
    return { rewarded: true, gained: { sanity, xp }, character };
  }

  /** Reserva um dos prêmios do dia na fila do usuário: dois toques juntos não valem dois. */
  private async claim(userId: string, now: Date): Promise<boolean> {
    if ((await this.character.status(userId)) !== 'active') return false;
    return this.ledger.enqueue(userId, async () => {
      const state = await this.ledger.getState(userId);
      const today = localDayKey(now, normalizeTzOffset(state.tzOffsetMinutes));
      const stored = state.extra?.recovery as StoredRecovery | undefined;
      const { left, nextAt } = rewardWindow(stored, today, now);
      if (!left || nextAt) return false;
      const count = (stored?.day === today ? stored.count : 0) + 1;
      const recovery: StoredRecovery = { day: today, count, lastAt: now.toISOString() };
      await this.ledger.setExtra(userId, { recovery });
      return true;
    });
  }

  private async grantXp(userId: string, xp: number, key: string, why: string, now: Date) {
    const result = await this.ledger.record({
      userId,
      kind: 'bonus',
      deltas: { xp, coins: 0, hp: 0 },
      idempotencyKey: key,
      dayKey: localDayKey(now, await this.character.tzOf(userId)),
      occurredAt: now,
      source: { event: 'recovery' },
      explanation: [`${why}: +${xp} XP`],
    });
    return result ? xp : 0;
  }

  private async storedBreak(userId: string, stretch: string): Promise<StoredBreak | null> {
    const stored = (await this.ledger.getState(userId)).extra?.ultradian as StoredBreak | undefined;
    return stored?.stretch === stretch ? stored : null;
  }

  private async closeBreak(
    userId: string,
    patch: Pick<InterventionLog, 'status' | 'snoozedUntil'>,
  ): Promise<void> {
    await this.logs.updateMany(
      {
        userId: String(userId),
        triggerType: 'ultradian-break',
        status: { $in: ['pending', 'snoozed'] },
      },
      { $set: patch },
    );
  }
}
