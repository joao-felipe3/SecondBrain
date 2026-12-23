import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type * as WebPushType from 'web-push';
import { envString } from '../config/env';
import { normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { RoutineService } from '../routine/routine.service';
import { SettingsService } from '../settings/settings.service';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { isInQuietHours } from './rules/quiet-hours.util';
import { PushSubscription } from './schemas/push-subscription.schema';

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  data?: Record<string, unknown>;
  /** O que sai no lugar disto no modo privado. Obrigatório quando o texto cita algo que a pessoa escreveu. */
  discreet?: Pick<PushPayload, 'body' | 'tag'>;
}

export interface SendPushResult {
  sent: number;
  deferred: boolean;
  reason?: 'opt-out' | 'silenced' | 'quiet-hours' | 'vapid-not-configured' | 'no-subscriptions';
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private vapidConfigured = false;
  private readonly publicKey: string | null;
  private readonly privateKey: string | null;
  private readonly subject: string;

  constructor(
    @InjectModel(PushSubscription.name)
    private readonly subModel: Model<PushSubscription>,
    private readonly settingsService: SettingsService,
    private readonly routineService: RoutineService,
    private readonly ledger?: GameLedgerService,
  ) {
    this.publicKey = envString('VAPID_PUBLIC_KEY') ?? null;
    this.privateKey = envString('VAPID_PRIVATE_KEY') ?? null;
    this.subject = envString('VAPID_SUBJECT') ?? 'mailto:admin@secondbrain.local';
    this.vapidConfigured = Boolean(this.publicKey && this.privateKey);
  }

  private async loadWebPush(): Promise<typeof WebPushType | null> {
    if (!this.publicKey || !this.privateKey) return null;
    try {
      const mod = (await import('web-push')) as typeof WebPushType & {
        default?: typeof WebPushType;
      };
      const wp = mod.default ?? mod;
      wp.setVapidDetails(this.subject, this.publicKey, this.privateKey);
      return wp;
    } catch (err) {
      this.logger.warn(
        `VAPID/web-push unavailable: ${err instanceof Error ? err.message : String(err)}`,
      );
      return null;
    }
  }

  getVapidPublicKey(): { publicKey: string | null; configured: boolean } {
    return { publicKey: this.publicKey, configured: this.vapidConfigured };
  }

  async subscribe(
    userId: string = DEFAULT_USER_ID,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  ): Promise<{ ok: true }> {
    // o corpo do pedido pode trazer um objeto com operadores do Mongo: só texto entra na consulta
    const owner = String(userId);
    const endpoint = String(subscription.endpoint);
    const keys = { p256dh: String(subscription.keys.p256dh), auth: String(subscription.keys.auth) };
    await this.subModel
      .updateOne(
        { userId: owner, endpoint },
        { $set: { userId: owner, endpoint, keys } },
        { upsert: true },
      )
      .exec();
    return { ok: true };
  }

  async unsubscribe(userId: string = DEFAULT_USER_ID, endpoint: string): Promise<{ ok: true }> {
    await this.subModel.deleteOne({ userId: String(userId), endpoint: String(endpoint) }).exec();
    return { ok: true };
  }

  async sendPush(
    userId: string = DEFAULT_USER_ID,
    payload: PushPayload,
    now: Date = new Date(),
  ): Promise<SendPushResult> {
    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    if (!settings?.pushNotificationsEnabled) {
      return { sent: 0, deferred: false, reason: 'opt-out' };
    }
    if (settings.silenceNotifications) {
      return { sent: 0, deferred: false, reason: 'silenced' };
    }

    const blocks = await this.routineService
      .list(userId)
      .catch(() => [] as Awaited<ReturnType<RoutineService['list']>>);
    const sleepBlocks = blocks.filter((b) => b.kind === 'sleep');
    // o silêncio vale no horário do usuário (o app guarda `getTimezoneOffset`, de sinal invertido)
    const state = await this.ledger?.getState(userId);
    const tzOffsetMinutes = state ? -normalizeTzOffset(state.tzOffsetMinutes) : 0;
    if (
      isInQuietHours({
        now,
        tzOffsetMinutes,
        settings,
        sleepBlocks,
      })
    ) {
      return { sent: 0, deferred: true, reason: 'quiet-hours' };
    }

    if (!this.vapidConfigured) {
      return { sent: 0, deferred: false, reason: 'vapid-not-configured' };
    }

    const subs = await this.subModel.find({ userId }).lean().exec();
    if (subs.length === 0) {
      return { sent: 0, deferred: false, reason: 'no-subscriptions' };
    }

    const webPush = await this.loadWebPush();
    if (!webPush) {
      return { sent: 0, deferred: false, reason: 'vapid-not-configured' };
    }

    let sent = 0;
    const { discreet, ...open } = payload;
    const bodyStr = JSON.stringify(settings.privateMode ? { ...open, ...discreet } : open);
    for (const sub of subs) {
      try {
        await webPush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, bodyStr);
        sent += 1;
      } catch (err: unknown) {
        const statusCode = (err as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await this.subModel.deleteOne({ _id: sub._id }).exec();
        }
      }
    }

    return { sent, deferred: false };
  }
}
