import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { addDays, localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { PushService, mayArriveLater } from '../notifications-push/push.service';
import { BatchPrepPlan, type KitchenReminderData } from '../nutrition/schemas/batch-prep-plan.schema';
import { BodyMeasurement } from '../nutrition/schemas/body-measurement.schema';
import { HealthProfile } from '../nutrition/schemas/health-profile.schema';
import { ShoppingList } from '../nutrition/schemas/shopping-list.schema';
import { SettingsService } from '../settings/settings.service';
import { AbsenceCalendar } from '../shared/absence/absence-calendar.service';
import { JobQueue } from '../shared/jobs/job-queue.service';
import { KITCHEN_JOB } from './notice-jobs';

const CHECK_EVERY_MS = 5 * 60_000;
/** A hora do lembrete de medidas, e o intervalo entre um e outro. */
const MEASURE_MINUTE = 9 * 60;
const MEASURE_EVERY_DAYS = 14;

/**
 * Leva para o celular os lembretes da Cozinha (Fase 19): os da véspera (item 11), na hora de cada um, e o de medidas
 * corporais (item 35), só para quem o ligou. O lembrete é relido na entrega: feito ou dispensado, ele não sai.
 */
@Injectable()
export class KitchenNoticesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(KitchenNoticesService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(BatchPrepPlan.name) private readonly plans: Model<BatchPrepPlan>,
    @InjectModel(ShoppingList.name) private readonly shopping: Model<ShoppingList>,
    @InjectModel(HealthProfile.name) private readonly profiles: Model<HealthProfile>,
    @InjectModel(BodyMeasurement.name) private readonly measurements: Model<BodyMeasurement>,
    private readonly ledger: GameLedgerService,
    private readonly settings: SettingsService,
    private readonly push: PushService,
    private readonly queue: JobQueue,
    private readonly absences: AbsenceCalendar,
  ) {}

  onModuleInit(): void {
    this.queue.register(KITCHEN_JOB, ({ userId, day, reminderId }) =>
      this.deliver(String(userId), String(day), String(reminderId)),
    );
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        this.logger.warn(`Cozinha: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Põe na fila os lembretes cuja hora chegou e manda o de medidas. */
  async sweep(now: Date = new Date()): Promise<void> {
    await this.sweepReminders(now);
    await this.sweepMeasurements(now);
  }

  async deliver(userId: string, day: string, reminderId: string, now: Date = new Date()) {
    // passou da meia-noite: "descongele hoje" já não vale
    if ((await this.localTime(userId, now)).day !== day) return;
    if (!(await this.wantsKitchen(userId))) return;
    const reminder = (await this.pendingOn(userId, day)).find((one) => one.id === reminderId);
    if (!reminder) return;
    if (reminder.kind === 'buy_missing' && !(await this.hasSomethingToBuy(userId, reminder))) return;

    const result = await this.push.sendPush(
      userId,
      {
        title: reminder.title,
        body: reminder.detail || 'Toque para ver no Mercado.',
        tag: `kitchen-${reminder.id}`,
        data: { url: '/market' },
        // refeição e texto escrito pela pessoa não vão para a tela no modo privado
        discreet: { title: 'Cozinha', body: 'Há um lembrete da cozinha para hoje.' },
      },
      now,
      // a hora é a do cardápio, à noite: sem isto, o silêncio o seguraria para depois de valer
      { chosenTime: true },
    );
    if (mayArriveLater(result)) throw new Error(`O aviso não saiu: ${result.reason}`);
  }

  private async sweepReminders(now: Date): Promise<void> {
    const owners = await this.plans.distinct('userId', { 'reminders.status': 'pending' });
    for (const userId of owners) {
      if (!(await this.wantsKitchen(userId))) continue;
      const { day, minute } = await this.localTime(userId, now);
      if ((await this.absences.away(userId)).has(day)) continue;
      for (const { id, remindMinute } of await this.pendingOn(userId, day)) {
        if (remindMinute > minute) continue;
        await this.queue.add(
          KITCHEN_JOB,
          `${userId}:${day}:${id}`,
          { userId, day, reminderId: id },
          now,
        );
        this.queue.wake();
      }
    }
  }

  private async sweepMeasurements(now: Date): Promise<void> {
    const wanting = await this.profiles
      .find({ measurementRemindersEnabled: true, numberlessMode: { $ne: true } })
      .lean()
      .exec();
    for (const { userId } of wanting) {
      const { pushNotificationsEnabled } = await this.settings.getSettings(userId);
      if (!pushNotificationsEnabled) continue;
      const { day, minute } = await this.localTime(userId, now);
      if (minute < MEASURE_MINUTE || (await this.absences.away(userId)).has(day)) continue;
      const since = addDays(day, -MEASURE_EVERY_DAYS);
      const state = await this.ledger.getState(userId);
      const lastNotice = state.extra?.measureNoticeDay as string | undefined;
      if (lastNotice && lastNotice > since) continue;
      if (await this.measurements.exists({ userId, date: { $gt: since } })) continue;

      const result = await this.push.sendPush(
        userId,
        {
          title: 'Medidas, se quiser',
          body: 'Faz um tempo desde o último registro. É opcional, e serve só para ver a tendência.',
          tag: 'body-measurements',
          data: { url: '/home' },
          discreet: { title: 'SecondBrain', body: 'Toque para ver no app.' },
        },
        now,
      );
      if (result.sent > 0) await this.ledger.setExtra(userId, { measureNoticeDay: day });
    }
  }

  private async pendingOn(userId: string, day: string): Promise<KitchenReminderData[]> {
    const plans = await this.plans
      .find({ userId: { $eq: userId }, 'reminders.remindDate': day })
      .lean()
      .exec();
    return plans
      .flatMap((plan) => plan.reminders)
      .filter((one) => one.remindDate === day && one.status === 'pending');
  }

  /** A lista toda riscada dispensa o "comprar o que falta". */
  private async hasSomethingToBuy(userId: string, reminder: KitchenReminderData): Promise<boolean> {
    const weekStart = reminder.id.replace(/^rem_buy_/, '');
    const list = await this.shopping
      .findOne({ userId: { $eq: userId }, weekStart: { $eq: weekStart } })
      .lean()
      .exec();
    return !list || list.items.some((item) => !item.checked);
  }

  private async wantsKitchen(userId: string): Promise<boolean> {
    const settings = await this.settings.getSettings(userId);
    return Boolean(settings.pushNotificationsEnabled) && settings.notifyKitchen !== false;
  }

  private async localTime(userId: string, now: Date) {
    const tz = normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
    const at = new Date(now.getTime() - tz * 60_000);
    return { day: localDayKey(now, tz), minute: at.getUTCHours() * 60 + at.getUTCMinutes() };
  }
}
