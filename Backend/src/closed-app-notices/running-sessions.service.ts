import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { PushService, mayArriveLater } from '../notifications-push/push.service';
import type { SessionKind } from '../pomodoro/pomodoro-session.schema';
import { RecoveryService } from '../recovery/recovery.service';
import { SettingsService } from '../settings/settings.service';
import { RunningSession } from './running-session.schema';
import { END_NOTICES, TOO_LATE_MS, advance, dueAtOf, type Clock } from './running-session.util';
import type { AnnounceClockDto } from './running-sessions.dto';

const CHECK_EVERY_MS = 60_000;
const SHORTEST_WAIT_MS = 500;
const KEEP_MS = 60 * 60_000;
/** O aviso do fim só serve por uns minutos. */
const NOTICE_TTL_SECONDS = 5 * 60;
/** Quanto esperar para tentar de novo quando o serviço de avisos não responde. */
const RETRY_MS = [10_000, 30_000];

const fieldsOf = (clock: Clock) => ({
  ...clock,
  dueAt: dueAtOf(clock),
  expireAt: new Date(clock.endsAt.getTime() + KEEP_MS),
});

/**
 * Avisa o fim do foco e da pausa com o app fechado (Fase 17, itens 16 e 30). O navegador conta o que corre nele. Com a
 * tela acordada, ela mostra o fim e conta na hora, e os outros aparelhos são avisados. Sem a palavra dela, o servidor
 * avisa sozinho e segue para a pausa que viria depois. A pausa ultradiana, no meio de um foco longo, vai junto.
 */
@Injectable()
export class RunningSessionsService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(RunningSessionsService.name);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private wakesAt = 0;
  private isOn = false;

  constructor(
    @InjectModel(RunningSession.name) private readonly model: Model<RunningSession>,
    private readonly push: PushService,
    private readonly settings: SettingsService,
    private readonly recovery: RecoveryService,
  ) {}

  onApplicationBootstrap(): void {
    this.isOn = runsBackgroundWork();
    this.wakeAt(Date.now());
  }

  onModuleDestroy(): void {
    this.isOn = false;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  async announce(
    userId: string,
    device: string,
    { running, ended }: AnnounceClockDto,
    now: Date = new Date(),
  ): Promise<void> {
    const mine = { userId: String(userId), device: String(device) };
    let before: Pick<RunningSession, 'kind'> | null;
    if (running) {
      const { kind, secondsLeft, next, ultradian } = running;
      const after = (seconds: number) => new Date(now.getTime() + seconds * 1000);
      const fields = fieldsOf({
        kind,
        endsAt: after(secondsLeft),
        next: next ? { kind: next.kind, seconds: next.seconds } : null,
        ultradian: ultradian ? { stretch: ultradian.stretch, at: after(ultradian.seconds) } : null,
      });
      before = await this.model.findOneAndUpdate(mine, { $set: fields }, { upsert: true }).lean();
      this.wakeAt(fields.dueAt.getTime());
    } else {
      before = await this.model.findOneAndDelete(mine).lean();
    }
    // sem o registro de antes, o servidor já tinha avisado sozinho
    if (ended && before?.kind === ended.kind) await this.tell(userId, ended.kind, ended.shownOn, now);
  }

  /** Avisa o que acabou sem a tela contar: app fechado, celular dormindo ou aba parada pelo navegador. */
  async sweep(now: Date = new Date()): Promise<void> {
    const due = await this.model.find({ dueAt: { $lte: now } }).lean();
    for (const session of due) {
      const { userId, kind, endsAt, next, ultradian } = session;
      const { clock, ended, stretch } = advance({ kind, endsAt, next, ultradian }, now);
      // se a tela falou neste meio-tempo, o registro mudou e o aviso é dela
      const same = { _id: session._id, dueAt: session.dueAt };
      const claimed = clock
        ? await this.model.findOneAndUpdate(same, { $set: fieldsOf(clock) }).lean()
        : await this.model.findOneAndDelete(same).lean();
      if (!claimed) continue;
      // quem avisa a pausa é a própria intervenção, criada aqui ou na tela, uma vez só
      if (stretch) {
        await this.recovery.breakDue(userId, stretch).catch((error: unknown) => this.warn(error));
      }
      if (!ended || now.getTime() - ended.at.getTime() > TOO_LATE_MS) continue;
      await this.tell(userId, ended.kind, null, now);
    }
  }

  private async tell(
    userId: string,
    kind: SessionKind,
    shownOn: string | null | undefined,
    now: Date,
    attempt = 0,
  ): Promise<void> {
    try {
      const { notifySessionEnd } = await this.settings.getSettings(userId);
      if (notifySessionEnd === false) return;
      const result = await this.push.sendPush(
        userId,
        {
          ...END_NOTICES[kind],
          tag: 'pomodoro',
          renotify: true,
          // o cronômetro aparece em qualquer sala: tocar no aviso só traz o app para a frente
          data: { url: '/', stay: true },
        },
        now,
        // foi a pessoa que ligou o cronômetro: o fim dele vale também no horário de silêncio e na ausência
        { chosenTime: true, ttlSeconds: NOTICE_TTL_SECONDS, except: shownOn ?? undefined },
      );
      const wait = RETRY_MS[attempt];
      if (!wait || !mayArriveLater(result)) return;
      setTimeout(() => {
        if (this.isOn) void this.tell(userId, kind, shownOn, new Date(), attempt + 1);
      }, wait).unref();
    } catch (error) {
      this.warn(error);
    }
  }

  /** Marca a próxima conferência. Uma que já esteja marcada para antes continua valendo. */
  private wakeAt(at: number): void {
    if (!this.isOn || (this.timer && this.wakesAt <= at)) return;
    if (this.timer) clearTimeout(this.timer);
    this.wakesAt = at;
    this.timer = setTimeout(() => void this.check(), Math.max(SHORTEST_WAIT_MS, at - Date.now()));
  }

  private async check(): Promise<void> {
    this.timer = null;
    let next = Date.now() + CHECK_EVERY_MS;
    try {
      await this.sweep();
      const first = await this.model.findOne().sort({ dueAt: 1 }).select({ dueAt: 1 }).lean();
      if (first) next = Math.min(next, first.dueAt.getTime());
    } catch (error) {
      this.warn(error);
    }
    this.wakeAt(next);
  }

  private warn(error: unknown): void {
    this.logger.warn(`Fim do foco: ${error instanceof Error ? error.message : String(error)}`);
  }
}
