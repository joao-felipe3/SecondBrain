import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import * as webPush from 'web-push';
import { envString } from '../config/env';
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

  constructor(
    @InjectModel(PushSubscription.name)
    private readonly subModel: Model<PushSubscription>,
    private readonly settingsService: SettingsService,
    private readonly routineService: RoutineService,
  ) {
    const pub = envString('VAPID_PUBLIC_KEY') ?? null;
    const priv = envString('VAPID_PRIVATE_KEY') ?? null;
    const subject = envString('VAPID_SUBJECT') ?? 'mailto:admin@secondbrain.local';
    this.publicKey = pub;

    if (pub && priv) {
      try {
        webPush.setVapidDetails(subject, pub, priv);
        this.vapidConfigured = true;
      } catch (err) {
        this.logger.warn(`VAPID configuration invalid: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  getVapidPublicKey(): { publicKey: string | null; configured: boolean } {
    return { publicKey: this.publicKey, configured: this.vapidConfigured };
  }

  async subscribe(
    userId: string = DEFAULT_USER_ID,
    subscription: { endpoint: string; keys: { p256dh: string; auth: string } },
  ): Promise<{ ok: true }> {
    await this.subModel
      .updateOne(
        { userId, endpoint: subscription.endpoint },
        { $set: { userId, endpoint: subscription.endpoint, keys: subscription.keys } },
        { upsert: true },
      )
      .exec();
    return { ok: true };
  }

  async unsubscribe(userId: string = DEFAULT_USER_ID, endpoint: string): Promise<{ ok: true }> {
    await this.subModel.deleteOne({ userId, endpoint }).exec();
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

    const blocks = await this.routineService.list(userId).catch(() => [] as Awaited<ReturnType<RoutineService['list']>>);
    const sleepBlocks = blocks.filter((b) => b.kind === 'sleep');
    if (
      isInQuietHours({
        now,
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

    let sent = 0;
    const bodyStr = JSON.stringify(payload);
    for (const sub of subs) {
      try {
        await webPush.sendNotification(
          { endpoint: sub.endpoint, keys: sub.keys },
          bodyStr,
        );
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
