import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ClosingService } from '../../routine/closing/closing.service';
import { RoutineService } from '../../routine/routine.service';
import { SettingsService } from '../../settings/settings.service';
import { addDays, localDayKey, normalizeTzOffset } from '../rules/game-days.util';
import { clampSanity } from '../rules/sanity-rules.util';
import {
  LOCK_TUNING,
  lockWindow,
  looseningDay,
  sourceKey,
  type LockSource,
  type LockWindow,
} from '../rules/source-lock.util';
import { VITAL_THRESHOLDS } from '../rules/vitals-view.util';
import { GameReward } from '../schemas/game-reward.schema';
import {
  SourceLock,
  type LockRelease,
  type LockReleaseKind,
  type PendingLockChange,
} from '../schemas/source-lock.schema';
import { CharacterService } from './character.service';
import { EnergyReaderService } from './energy-reader.service';
import { GameLedgerService } from './game-ledger.service';

const DAY_MS = 24 * 60 * 60_000;
const REASON_MAX = 200;
/** Só para o relatório da semana e o histórico recente. */
const RELEASES_KEPT = 90;

/** A mudança que esperava, sem o dia dela. */
function changeOf<T extends { fromDay: string }>(pending: T): Omit<T, 'fromDay'> {
  const change: Partial<T> = { ...pending };
  delete change.fromDay;
  return change as Omit<T, 'fromDay'>;
}

/** Uma fonte trancada e a recompensa que a abre: é ela que a tela do Guardião oferece. */
export interface LockedSource extends LockSource {
  rewardId: string;
}

export interface LockSettings {
  enabled: boolean;
  /** Ligada, mas o prazo acabou e ninguém renovou: não tranca mais. */
  expired: boolean;
  expiresAt: string | null;
  includeOffDays: boolean;
  dailyLimitMinutes: number;
  pending: PendingLockChange | null;
}

export interface LockState extends LockSettings {
  /** As janelas de ontem a amanhã, para o Guardião seguir sem rede. */
  windows: LockWindow[];
  /** A janela que vale agora, ou `null` com as fontes abertas. */
  current: LockWindow | null;
  sources: LockedSource[];
  /** Emergência ou folga já usada hoje. */
  released: LockReleaseKind | null;
  /** Energia ou Sanidade críticas: o app oferece abrir mão da trava hoje (RF10). */
  canRest: boolean;
}

export interface UpdateLockInput {
  enabled?: boolean;
  /** Ligar e renovar pedem confirmação explícita. */
  confirmed?: boolean;
  includeOffDays?: boolean;
  dailyLimitMinutes?: number;
}

/** A trava das fontes (extensão da Fase 6): quem tranca é o Guardião do computador; aqui mora o combinado. */
@Injectable()
export class SourceLockService {
  constructor(
    @InjectModel(SourceLock.name) private readonly locks: Model<SourceLock>,
    @InjectModel(GameReward.name) private readonly rewards: Model<GameReward>,
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
    private readonly energy: EnergyReaderService,
    private readonly routine: RoutineService,
    private readonly closing: ClosingService,
    private readonly settings: SettingsService,
  ) {}

  async tzOf(userId: string): Promise<number> {
    return normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
  }

  async today(userId: string, now: Date): Promise<string> {
    return localDayKey(now, await this.tzOf(userId));
  }

  /** O documento da trava, já com a mudança que esperava o dia de hoje. */
  private async load(userId: string, now: Date): Promise<SourceLock | null> {
    const doc = await this.locks.findOne({ userId: String(userId) }).exec();
    if (!doc?.pending || (await this.today(userId, now)) < doc.pending.fromDay) return doc;
    doc.set({ ...changeOf(doc.pending), pending: null });
    await doc.save();
    return doc;
  }

  private settingsOf(doc: SourceLock | null, now: Date): LockSettings {
    return {
      enabled: doc?.enabled === true,
      expired: doc?.enabled === true && (!doc.expiresAt || doc.expiresAt <= now),
      expiresAt: doc?.expiresAt?.toISOString() ?? null,
      includeOffDays: doc?.includeOffDays === true,
      dailyLimitMinutes: doc?.dailyLimitMinutes ?? LOCK_TUNING.dailyLimitMinutes,
      pending: doc?.pending ?? null,
    };
  }

  /** O combinado, sem calcular as janelas do dia. */
  async terms(userId: string, now: Date = new Date()): Promise<LockSettings> {
    return this.settingsOf(await this.load(userId, now), now);
  }

  /** Vale o "afrouxar só amanhã"? */
  async isOn(userId: string, now: Date = new Date()): Promise<boolean> {
    const { enabled, expired } = await this.terms(userId, now);
    return enabled && !expired;
  }

  /** Aplica nas recompensas o que esperava o dia de hoje. */
  async settleRewards(userId: string, now: Date = new Date()): Promise<void> {
    const today = await this.today(userId, now);
    const waiting = await this.rewards.find({ userId, 'pending.fromDay': { $lte: today } });
    for (const doc of waiting) {
      const { remove, ...change } = changeOf(doc.pending!);
      if (remove) {
        await doc.deleteOne();
        continue;
      }
      doc.set({ ...change, pending: null });
      await doc.save();
    }
  }

  /** O que está trancado: as fontes das recompensas ativas, sem repetir (RF2). */
  async lockedSources(userId: string, exceptRewardId?: string): Promise<LockedSource[]> {
    const docs = await this.rewards
      .find({ userId, active: { $ne: false }, 'sources.0': { $exists: true } })
      .sort({ createdAt: 1, _id: 1 })
      .lean();
    const byKey = new Map<string, LockedSource>();
    for (const doc of docs) {
      const rewardId = String(doc._id);
      if (rewardId === exceptRewardId) continue;
      for (const { matchType, pattern } of doc.sources) {
        const key = sourceKey({ matchType, pattern });
        if (!byKey.has(key)) byKey.set(key, { matchType, pattern, rewardId });
      }
    }
    return [...byKey.values()];
  }

  private async windowsOf(
    userId: string,
    doc: SourceLock,
    releases: LockRelease[],
    now: Date,
  ): Promise<LockWindow[]> {
    const tzOffsetMinutes = await this.tzOf(userId);
    const today = localDayKey(now, tzOffsetMinutes);
    const days = [-1, 0, 1].map((offset) => addDays(today, offset));
    const [routine, closed, settings] = await Promise.all([
      this.routine.inForce(userId, addDays(today, -1), 2),
      this.closing.closedAtOf(userId, days),
      this.settings.getSettings(userId),
    ]);
    return days
      .map((day) =>
        lockWindow({
          routine,
          day,
          tzOffsetMinutes,
          shutdownHour: Number(settings.shutdownHour ?? 22),
          includeOffDays: doc.includeOffDays,
          closedAt: closed.get(day),
          releasedAt: releases.find((release) => release.day === day)?.at,
        }),
      )
      .filter((window): window is LockWindow => window !== null);
  }

  async state(userId: string, now: Date = new Date()): Promise<LockState> {
    await this.settleRewards(userId, now);
    const doc = await this.load(userId, now);
    const base = this.settingsOf(doc, now);
    const sources = await this.lockedSources(userId);
    const off = { ...base, windows: [], current: null, sources, released: null, canRest: false };
    // sem moedas não haveria como abrir as fontes: com o jogo parado, a trava para junto (RF20)
    if (!doc || !base.enabled || base.expired || !sources.length) return off;
    if ((await this.character.status(userId)) !== 'active') return off;

    const until = doc.expiresAt!.getTime();
    const windows = (await this.windowsOf(userId, doc, doc.releases, now))
      .map((window) => ({ ...window, endsAt: Math.min(window.endsAt, until) }))
      .filter((window) => window.endsAt > window.startsAt);
    const at = now.getTime();
    const current = windows.find((w) => at >= w.startsAt && at < w.endsAt) ?? null;
    const today = await this.today(userId, now);
    return {
      ...base,
      windows,
      sources,
      current,
      released: doc.releases.find((release) => release.day === today)?.kind ?? null,
      canRest: current !== null && (await this.isDrained(userId, now)),
    };
  }

  private async isDrained(userId: string, now: Date): Promise<boolean> {
    const [energy, state] = await Promise.all([
      this.energy.read(userId, now),
      this.ledger.getState(userId),
    ]);
    return (
      energy.level < VITAL_THRESHOLDS.energy.critical ||
      clampSanity(state.extra?.sanity) < VITAL_THRESHOLDS.sanity.critical
    );
  }

  /** Endurecer vale na hora; afrouxar, a partir de amanhã (RF9). */
  async update(userId: string, input: UpdateLockInput, now: Date = new Date()): Promise<LockState> {
    const owner = String(userId);
    const current = await this.terms(owner, now);
    const on = current.enabled && !current.expired;
    const set: Record<string, unknown> = {};
    const later: Omit<PendingLockChange, 'fromDay'> = current.pending ? changeOf(current.pending) : {};

    if (input.enabled === true) {
      await this.assertCanTurnOn(owner, input.confirmed === true);
      set.enabled = true;
      set.expiresAt = new Date(now.getTime() + LOCK_TUNING.validDays * DAY_MS);
      delete later.enabled;
    } else if (input.enabled === false) {
      if (on) later.enabled = false;
      else set.enabled = false;
    }
    if (input.includeOffDays !== undefined) {
      delete later.includeOffDays;
      if (on && current.includeOffDays && !input.includeOffDays) later.includeOffDays = false;
      else set.includeOffDays = input.includeOffDays;
    }
    if (input.dailyLimitMinutes !== undefined) {
      delete later.dailyLimitMinutes;
      if (on && input.dailyLimitMinutes > current.dailyLimitMinutes) {
        later.dailyLimitMinutes = input.dailyLimitMinutes;
      } else {
        set.dailyLimitMinutes = input.dailyLimitMinutes;
      }
    }
    set.pending = Object.keys(later).length
      ? { ...later, fromDay: looseningDay(await this.today(owner, now)) }
      : null;
    await this.locks.updateOne({ userId: owner }, { $set: set }, { upsert: true }).exec();
    return this.state(owner, now);
  }

  private async assertCanTurnOn(userId: string, confirmed: boolean): Promise<void> {
    if (!confirmed) throw new BadRequestException('Confirme o que muda antes de ligar a trava.');
    if ((await this.character.status(userId)) !== 'active') {
      throw new BadRequestException('A trava precisa da gamificação ligada: é com moedas que se abre.');
    }
    if (!(await this.lockedSources(userId)).length) {
      throw new BadRequestException(
        'Crie primeiro uma recompensa que abra um site, app ou canal do YouTube.',
      );
    }
  }

  /**
   * Abre tudo até o fim do dia. A emergência não pede nada além do motivo e pode chegar atrasada, porque funciona sem
   * rede: vale a hora em que foi apertada. `false` se não havia trava valendo naquela hora.
   */
  async release(
    userId: string,
    input: { kind: LockReleaseKind; reason?: string; at?: Date },
    now: Date = new Date(),
  ): Promise<boolean> {
    const owner = String(userId);
    const at = input.at && input.at < now ? input.at : now;
    const { windows, canRest } = await this.state(owner, at);
    const window = windows.find((w) => at.getTime() >= w.startsAt && at.getTime() < w.endsAt);
    if (!window) return false;
    if (input.kind === 'wellbeing' && !canRest) {
      throw new BadRequestException('A folga aparece quando a Energia ou a Sanidade estão críticas.');
    }
    const release: LockRelease = {
      day: window.day,
      at,
      kind: input.kind,
      reason: (input.reason ?? '').trim().slice(0, REASON_MAX),
    };
    const saved = await this.locks
      .updateOne(
        { userId: owner, 'releases.day': { $ne: window.day } },
        { $push: { releases: { $each: [release], $slice: -RELEASES_KEPT } } },
      )
      .exec();
    return saved.modifiedCount > 0;
  }

  async releasesSince(userId: string, day: string): Promise<LockRelease[]> {
    const doc = await this.locks
      .findOne({ userId: String(userId) })
      .lean()
      .exec();
    return (doc?.releases ?? []).filter((release) => release.day >= day);
  }
}
