import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { PushService, retryLater } from '../notifications-push/push.service';
import { dueFilters, NOTICE_GRACE_DAYS } from '../relationships/relationship-due.rules';
import { RelationshipCareItem } from '../relationships/schemas/relationship-care-item.schema';
import { RelationshipDate } from '../relationships/schemas/relationship-date.schema';
import { RelationshipGift } from '../relationships/schemas/relationship-gift.schema';
import { RelationshipProtectedBlock } from '../relationships/schemas/relationship-protected-block.schema';
import { RelationshipThread } from '../relationships/schemas/relationship-thread.schema';
import { RelationshipVault } from '../relationships/schemas/relationship-vault.schema';
import { addDays } from '../routine/routine.util';
import { SettingsService } from '../settings/settings.service';
import { AbsenceCalendar } from '../shared/absence/absence-calendar.service';
import { JobPostponed, JobQueue } from '../shared/jobs/job-queue.service';
import { RELATIONSHIP_JOB } from './notice-jobs';

const CHECK_EVERY_MS = 5 * 60_000;
/** Hora local mínima para avisos discretos do Quarto & Diário (09:00), sem acordar de madrugada. */
const REMINDER_START_MINUTE = 9 * 60;
/** No horário de silêncio, tenta de novo daqui a meia hora, ainda no mesmo dia. */
const QUIET_RECHECK_MS = 30 * 60_000;

const CAN_NOTIFY = { paused: { $ne: true }, discreteNotifications: { $ne: false } };

/**
 * Leva para o celular e relógio os lembretes discretos da Fase 20 (Itens 9, 15, 19 e 41):
 * fios abertos, datas importantes escalonadas, prazos de compra de presentes, ajudas combinadas e reservas.
 * Cada lembrete avisa uma vez só: `lastNoticeDay` guarda até que dia já foi avisado.
 * NUNCA inclui nome, assunto nem conteúdo — apenas "Você tem um lembrete" (inclusive no relógio).
 * Silencia completamente quando o Quarto está pausado (Item 45).
 */
@Injectable()
export class RelationshipNoticesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RelationshipNoticesService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(RelationshipVault.name) private readonly vaults: Model<RelationshipVault>,
    @InjectModel(RelationshipThread.name) private readonly threads: Model<RelationshipThread>,
    @InjectModel(RelationshipDate.name) private readonly dates: Model<RelationshipDate>,
    @InjectModel(RelationshipGift.name) private readonly gifts: Model<RelationshipGift>,
    private readonly ledger: GameLedgerService,
    private readonly settings: SettingsService,
    private readonly push: PushService,
    private readonly queue: JobQueue,
    private readonly absences: AbsenceCalendar,
    @InjectModel(RelationshipCareItem.name) private readonly care: Model<RelationshipCareItem>,
    @InjectModel(RelationshipProtectedBlock.name)
    private readonly blocks: Model<RelationshipProtectedBlock>,
  ) {}

  onModuleInit(): void {
    this.queue.register(RELATIONSHIP_JOB, ({ userId, day }) =>
      this.deliver(String(userId), String(day)),
    );
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        this.logger.warn(`Relacionamentos: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Enfileira no máximo 1 aviso discreto por dia quando há lembretes vencendo no Quarto. */
  async sweep(now: Date = new Date()): Promise<void> {
    const activeVaults = await this.vaults.find(CAN_NOTIFY).select('userId lastNoticeDay').lean().exec();

    for (const { userId, lastNoticeDay } of activeVaults) {
      if (!(await this.wantsPush(userId))) continue;
      const { day, minute } = await this.localTime(userId, now);
      if (minute < REMINDER_START_MINUTE) continue;
      if ((await this.absences.away(userId)).has(day)) continue;
      if (!(await this.hasNews(userId, day, lastNoticeDay))) continue;

      await this.queue.add(RELATIONSHIP_JOB, `rel:${userId}:${day}`, { userId, day }, now);
      this.queue.wake();
    }
  }

  /** Relê estado do cofre e pendências na hora da entrega; envia sempre texto neutro (Item 41). */
  async deliver(userId: string, day: string, now: Date = new Date()): Promise<void> {
    if ((await this.localTime(userId, now)).day !== day) return;
    if (!(await this.wantsPush(userId))) return;

    const vault = await this.vaults
      .findOne({ userId: { $eq: userId }, ...CAN_NOTIFY })
      .select('lastNoticeDay')
      .lean()
      .exec();
    if (!vault || !(await this.hasNews(userId, day, vault.lastNoticeDay))) return;

    const result = await this.push.sendPush(
      userId,
      {
        title: 'Você tem um lembrete',
        body: 'Toque para abrir quando tiver privacidade.',
        tag: `relationship-reminder-${day}`,
        data: { url: '/home/room' },
        discreet: {
          title: 'Você tem um lembrete',
          body: 'Toque para abrir.',
        },
      },
      now,
    );
    if (result.sent) {
      await this.vaults.updateOne({ userId: { $eq: userId } }, { $set: { lastNoticeDay: day } }).exec();
      return;
    }
    if (result.reason === 'quiet-hours') {
      throw new JobPostponed(new Date(now.getTime() + QUIET_RECHECK_MS), result.reason);
    }
    retryLater(result);
  }

  /** Se há lembrete que ainda não foi avisado. */
  private async hasNews(userId: string, day: string, lastNoticeDay?: string | null): Promise<boolean> {
    const oldest = addDays(day, -NOTICE_GRACE_DAYS);
    const after = lastNoticeDay && lastNoticeDay > oldest ? lastNoticeDay : oldest;
    if (after >= day) return false;
    const due = dueFilters(userId, day, after);
    const counts = await Promise.all([
      this.threads.countDocuments(due.threads).exec(),
      this.dates.countDocuments(due.dates).exec(),
      this.gifts.countDocuments(due.gifts).exec(),
      this.care.countDocuments(due.care).exec(),
      this.blocks.countDocuments(due.blocks).exec(),
    ]);
    return counts.some((count) => count > 0);
  }

  private async wantsPush(userId: string): Promise<boolean> {
    const settings = await this.settings.getSettings(userId);
    return Boolean(settings.pushNotificationsEnabled) && !settings.silenceNotifications;
  }

  private async localTime(userId: string, now: Date) {
    const tz = normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
    const at = new Date(now.getTime() - tz * 60_000);
    return { day: localDayKey(now, tz), minute: at.getUTCHours() * 60 + at.getUTCMinutes() };
  }
}
