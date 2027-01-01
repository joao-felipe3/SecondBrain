import { Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import type * as WebPushType from 'web-push';
import { envString } from '../config/env';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { RoutineService } from '../routine/routine.service';
import { SettingsService } from '../settings/settings.service';
import { AbsenceCalendar } from '../shared/absence/absence-calendar.service';
import { JobPostponed } from '../shared/jobs/job-queue.service';
import { ProtectedWindowService } from '../shared/protected-window/protected-window.service';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { AppPush, isAppEndpoint, readServiceAccount } from './app-push';
import { isInQuietHours, type QuietHoursSettingsInput } from './rules/quiet-hours.util';
import { PushSubscription } from './schemas/push-subscription.schema';

export interface PushPayload {
  title: string;
  body: string;
  tag?: string;
  data?: Record<string, unknown>;
  /** Toca de novo mesmo quando troca um aviso da mesma `tag` que ainda está na tela. */
  renotify?: boolean;
  /** O que sai no lugar disto no modo privado. Obrigatório quando o texto cita algo que a pessoa escreveu. */
  discreet?: Pick<PushPayload, 'body' | 'tag'> & Partial<Pick<PushPayload, 'title'>>;
}

/** Por que um aparelho não recebeu. */
export type PushFailure =
  /** O navegador cancelou a inscrição: ela sai do banco. */
  | 'expired'
  /** A inscrição foi feita com outras chaves, ou as chaves daqui não valem. */
  | 'keys-refused'
  | 'refused'
  | 'unreachable';

export interface PushTestResult {
  sent: boolean;
  reason?: PushFailure | 'vapid-not-configured' | 'fcm-not-configured' | 'no-subscriptions';
  held?: 'silenced' | 'away' | 'quiet-hours' | 'protected-window';
}

/** O service worker (`Frontend/public/sw.js`) reconhece o teste por esta `tag`. */
const PUSH_TEST_TAG = 'push-test';
const DELIVERY_TIMEOUT_MS = 10_000;

export interface SendPushOptions {
  /**
   * A própria pessoa escolheu a hora: sai também no horário de silêncio e na ausência, e o celular não o segura para
   * depois.
   */
  chosenTime?: boolean;
  /** Sai também no tempo protegido: só para o fim do cronômetro que a própria pessoa ligou. */
  duringProtected?: boolean;
  /** Só interessa agora: o celular dormindo não o segura para depois. Os de hora escolhida já são assim. */
  urgent?: boolean;
  /** Por quanto tempo o aviso ainda serve. Depois disso, o aparelho que estava sem internet não o recebe mais. */
  ttlSeconds?: number;
  /** A inscrição do aparelho que já mostrou isto por conta própria. */
  except?: string;
  /** O que vai a mais só para este aparelho: os botões que mexem no relógio dele. */
  onDevice?: { endpoint: string; data: Record<string, unknown> };
}

export interface SendPushResult {
  sent: number;
  deferred: boolean;
  reason?:
    | 'opt-out'
    | 'silenced'
    | 'away'
    | 'quiet-hours'
    | 'protected-window'
    | 'vapid-not-configured'
    | 'no-subscriptions'
    | PushFailure;
  /** Quando conferir de novo, se foi o tempo protegido que segurou. */
  until?: Date;
}

/** O tempo protegido pode acabar antes (a pessoa o apagou): confere de tempos em tempos. */
const PROTECTED_RECHECK_MS = 15 * 60_000;

/** Quem falhou foi o serviço de avisos, e não uma escolha da pessoa: vale tentar de novo. */
export const mayArriveLater = ({ sent, reason }: SendPushResult): boolean =>
  !sent && (reason === 'unreachable' || reason === 'refused');

/** Para os trabalhos da fila: o que o tempo protegido segurou sai depois dele, e uma falha do serviço tenta de novo. */
export function retryLater(result: SendPushResult): void {
  if (!result.sent && result.until) throw new JobPostponed(result.until, result.reason);
  if (mayArriveLater(result)) throw new Error(`O aviso não saiu: ${result.reason}`);
}

@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);
  private vapidConfigured = false;
  private readonly publicKey: string | null;
  private readonly privateKey: string | null;
  private readonly subject: string;
  private readonly appPush: AppPush | null;

  constructor(
    @InjectModel(PushSubscription.name)
    private readonly subModel: Model<PushSubscription>,
    private readonly settingsService: SettingsService,
    private readonly routineService: RoutineService,
    private readonly absences: AbsenceCalendar,
    @Optional() private readonly ledger?: GameLedgerService,
    @Optional() private readonly protectedWindows?: ProtectedWindowService,
  ) {
    this.publicKey = envString('VAPID_PUBLIC_KEY') ?? null;
    this.privateKey = envString('VAPID_PRIVATE_KEY') ?? null;
    this.subject = envString('VAPID_SUBJECT') ?? 'mailto:admin@secondbrain.local';
    this.vapidConfigured = Boolean(this.publicKey && this.privateKey);
    const account = readServiceAccount(envString('FCM_SERVICE_ACCOUNT'));
    this.appPush = account ? new AppPush(account) : null;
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
    {
      chosenTime = false,
      duringProtected = false,
      urgent = chosenTime,
      ttlSeconds,
      except,
      onDevice,
    }: SendPushOptions = {},
  ): Promise<SendPushResult> {
    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    if (!settings?.pushNotificationsEnabled) {
      return { sent: 0, deferred: false, reason: 'opt-out' };
    }
    if (settings.silenceNotifications) {
      return { sent: 0, deferred: false, reason: 'silenced' };
    }

    if (!chosenTime && (await this.isAwayNow(userId, now))) {
      return { sent: 0, deferred: false, reason: 'away' };
    }
    if (!chosenTime && (await this.isQuietNow(userId, settings, now))) {
      return { sent: 0, deferred: true, reason: 'quiet-hours' };
    }
    const protectedUntil = duringProtected ? null : await this.protectedUntil(userId, now);
    if (protectedUntil) {
      return { sent: 0, deferred: true, reason: 'protected-window', until: protectedUntil };
    }

    if (!this.vapidConfigured && !this.appPush) {
      return { sent: 0, deferred: false, reason: 'vapid-not-configured' };
    }

    const all = await this.subModel.find({ userId }).lean().exec();
    const subs = all.filter(({ endpoint }) => endpoint !== except);
    if (subs.length === 0) {
      return { sent: 0, deferred: false, reason: 'no-subscriptions' };
    }

    const webPush = await this.loadWebPush();
    // cada aparelho tem o seu caminho, e só entra quem tem as chaves do caminho dele
    const reachable = subs.filter(({ endpoint }) => (isAppEndpoint(endpoint) ? this.appPush : webPush));
    if (reachable.length === 0) {
      return { sent: 0, deferred: false, reason: 'vapid-not-configured' };
    }

    const { discreet, ...open } = payload;
    // `plain`: o desenho do aviso no celular também não conta o assunto
    const message = settings.privateMode
      ? { ...open, ...discreet, data: { ...open.data, plain: true } }
      : open;
    const bodyFor = (endpoint: string) =>
      JSON.stringify(
        endpoint === onDevice?.endpoint
          ? { ...message, data: { ...message.data, ...onDevice.data } }
          : message,
      );
    const options: WebPushType.RequestOptions = {
      ...(urgent ? { urgency: 'high' } : {}),
      ...(ttlSeconds === undefined ? {} : { TTL: ttlSeconds }),
    };
    let sent = 0;
    let failure: PushFailure | undefined;
    for (const sub of reachable) {
      const problem = await this.deliver(webPush, sub, bodyFor(sub.endpoint), options);
      if (problem) failure ??= problem;
      else sent += 1;
    }
    return { sent, deferred: false, ...(sent === 0 && failure ? { reason: failure } : {}) };
  }

  /**
   * "Enviar teste": só para o aparelho que pediu. A pessoa acabou de tocar no botão, então sai mesmo no silêncio; `held`
   * conta que os avisos de verdade estão esperando agora.
   */
  async sendTest(userId: string, endpoint: string, now: Date = new Date()): Promise<PushTestResult> {
    const app = isAppEndpoint(String(endpoint));
    const webPush = app ? null : await this.loadWebPush();
    if (app && !this.appPush) return { sent: false, reason: 'fcm-not-configured' };
    if (!app && !webPush) return { sent: false, reason: 'vapid-not-configured' };
    const sub = await this.subModel
      .findOne({ userId: String(userId), endpoint: String(endpoint) })
      .lean()
      .exec();
    if (!sub) return { sent: false, reason: 'no-subscriptions' };

    const failure = await this.deliver(
      webPush,
      sub,
      JSON.stringify({
        title: 'Teste de aviso',
        body: 'Os avisos do SecondBrain chegam neste aparelho.',
        tag: PUSH_TEST_TAG,
        // o segundo teste também precisa aparecer
        renotify: true,
      }),
      // um teste que chegasse amanhã não diria nada
      { TTL: 60 },
    );
    if (failure) return { sent: false, reason: failure };

    const settings = await this.settingsService.getSettings(userId).catch(() => null);
    if (settings?.silenceNotifications) return { sent: true, held: 'silenced' };
    if (await this.isAwayNow(userId, now)) return { sent: true, held: 'away' };
    if (settings && (await this.isQuietNow(userId, settings, now))) {
      return { sent: true, held: 'quiet-hours' };
    }
    if (await this.protectedUntil(userId, now)) {
      return { sent: true, held: 'protected-window' };
    }
    return { sent: true };
  }

  /** Quando conferir de novo, ou `null` fora do tempo protegido. */
  private async protectedUntil(userId: string, now: Date): Promise<Date | null> {
    const status = await this.protectedWindows?.isActiveAt(userId, now).catch(() => null);
    if (!status?.active || !status.muteWorkNotices) return null;
    const recheck = now.getTime() + PROTECTED_RECHECK_MS;
    return new Date(status.until ? Math.min(Date.parse(status.until), recheck) : recheck);
  }

  private async isAwayNow(userId: string, now: Date): Promise<boolean> {
    const away = await this.absences.away(userId);
    if (!away.spans.length) return false;
    const state = await this.ledger?.getState(userId);
    return away.has(localDayKey(now, normalizeTzOffset(state?.tzOffsetMinutes)));
  }

  private async isQuietNow(
    userId: string,
    settings: QuietHoursSettingsInput,
    now: Date,
  ): Promise<boolean> {
    const blocks = await this.routineService
      .list(userId)
      .catch(() => [] as Awaited<ReturnType<RoutineService['list']>>);
    // o silêncio vale no horário do usuário (o app guarda `getTimezoneOffset`, de sinal invertido)
    const state = await this.ledger?.getState(userId);
    return isInQuietHours({
      now,
      tzOffsetMinutes: state ? -normalizeTzOffset(state.tzOffsetMinutes) : 0,
      settings,
      sleepBlocks: blocks.filter((b) => b.kind === 'sleep'),
    });
  }

  /** Entrega a um aparelho. Devolve o motivo quando não dá, ou `undefined`. */
  private async deliver(
    webPush: typeof WebPushType | null,
    sub: Pick<PushSubscription, '_id' | 'endpoint' | 'keys'>,
    body: string,
    options: WebPushType.RequestOptions = {},
  ): Promise<PushFailure | undefined> {
    try {
      if (isAppEndpoint(sub.endpoint)) {
        await this.appPush!.send({
          endpoint: sub.endpoint,
          key: sub.keys.auth,
          body,
          ttlSeconds: options.TTL,
          timeoutMs: DELIVERY_TIMEOUT_MS,
        });
      } else {
        await webPush!.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, body, {
          timeout: DELIVERY_TIMEOUT_MS,
          ...options,
        });
      }
      return undefined;
    } catch (err: unknown) {
      const status = (err as { statusCode?: number })?.statusCode;
      if (status === 404 || status === 410) {
        await this.subModel.deleteOne({ _id: sub._id }).exec();
        return 'expired';
      }
      // o endereço do aparelho não vai para o log: quem o tem pode tentar enviar para ele
      this.logger.warn(`Aviso recusado pelo serviço do navegador (${status ?? 'sem resposta'})`);
      if (!status) return 'unreachable';
      return status === 401 || status === 403 ? 'keys-refused' : 'refused';
    }
  }
}
