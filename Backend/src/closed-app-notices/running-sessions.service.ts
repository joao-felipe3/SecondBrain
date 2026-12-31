import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import {
  PushService,
  mayArriveLater,
  type PushPayload,
  type SendPushOptions,
} from '../notifications-push/push.service';
import { RecoveryService } from '../recovery/recovery.service';
import { SettingsService } from '../settings/settings.service';
import { dataChanges } from '../shared/live/change-feed';
import { currentRequestContext } from '../shared/live/request-context';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { NoticeActionsService } from './notice-actions.service';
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

/** Um relógio que corre em outro aparelho. */
export interface OtherClock {
  kind: RunningSession['kind'];
  secondsLeft: number;
  onPhone: boolean;
}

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
    private readonly tasks: TaskRepository,
    private readonly actions: NoticeActionsService,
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
    let before: Pick<RunningSession, 'kind' | 'taskId' | 'endpoint'> | null;
    if (running) {
      const { kind, secondsLeft, next, ultradian, taskId = null, endpoint = null } = running;
      const onPhone = running.onPhone === true;
      const after = (seconds: number) => new Date(now.getTime() + seconds * 1000);
      const fields = fieldsOf({
        kind,
        endsAt: after(secondsLeft),
        next: next ? { kind: next.kind, seconds: next.seconds } : null,
        ultradian: ultradian ? { stretch: ultradian.stretch, at: after(ultradian.seconds) } : null,
      });
      before = await this.model
        .findOneAndUpdate(mine, { $set: { ...fields, taskId, endpoint, onPhone } }, { upsert: true })
        .lean();
      this.wakeAt(fields.dueAt.getTime());
    } else {
      before = await this.model.findOneAndDelete(mine).lean();
    }
    if (running || before) this.changed(userId, currentRequestContext().clientId);
    // sem o registro de antes, o servidor já tinha avisado sozinho
    if (ended && before?.kind === ended.kind) await this.tell(userId, before, ended.shownOn, now);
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
      this.changed(userId);
      // quem avisa a pausa é a própria intervenção, criada aqui ou na tela, uma vez só
      if (stretch) {
        await this.recovery.breakDue(userId, stretch).catch((error: unknown) => this.warn(error));
      }
      if (!ended || now.getTime() - ended.at.getTime() > TOO_LATE_MS) continue;
      await this.tell(userId, { ...session, kind: ended.kind }, null, now);
    }
  }

  /** O que corre nos outros aparelhos da pessoa, o que acaba antes primeiro. */
  async others(userId: string, device: string, now: Date = new Date()): Promise<OtherClock[]> {
    const rows = await this.model
      .find({ userId: String(userId), device: { $ne: String(device) }, endsAt: { $gt: now } })
      .sort({ endsAt: 1 })
      .lean();
    return rows.map(({ kind, endsAt, onPhone }) => ({
      kind,
      secondsLeft: Math.round((endsAt.getTime() - now.getTime()) / 1000),
      onPhone: onPhone === true,
    }));
  }

  /** Os outros aparelhos buscam de novo o que corre. */
  private changed(userId: string, origin?: string): void {
    dataChanges.notify({ source: 'pomodoro', userId: String(userId), origin });
  }

  private async tell(
    userId: string,
    clock: Pick<RunningSession, 'kind' | 'taskId' | 'endpoint'>,
    shownOn: string | null | undefined,
    now: Date,
    attempt = 0,
  ): Promise<void> {
    try {
      const { notifySessionEnd } = await this.settings.getSettings(userId);
      if (notifySessionEnd === false) return;
      const { payload, onDevice } = await this.noticeOf(userId, clock, now);
      const result = await this.push.sendPush(
        userId,
        payload,
        now,
        // foi a pessoa que ligou o cronômetro: o fim dele vale também no silêncio, na ausência e no tempo protegido
        {
          chosenTime: true,
          duringProtected: true,
          ttlSeconds: NOTICE_TTL_SECONDS,
          except: shownOn ?? undefined,
          onDevice,
        },
      );
      const wait = RETRY_MS[attempt];
      if (!wait || !mayArriveLater(result)) return;
      setTimeout(() => {
        if (this.isOn) void this.tell(userId, clock, shownOn, new Date(), attempt + 1);
      }, wait).unref();
    } catch (error) {
      this.warn(error);
    }
  }

  /**
   * O aviso do fim com os botões dele. "Concluí" responde de qualquer aparelho. "Mais 10 min" mexe no relógio, que vive
   * num navegador só, e vai apenas para ele. O Bloco Maker fica sem: tem o esfriamento na tela.
   */
  private async noticeOf(
    userId: string,
    { kind, taskId, endpoint }: Pick<RunningSession, 'kind' | 'taskId' | 'endpoint'>,
    now: Date,
  ): Promise<{ payload: PushPayload; onDevice?: SendPushOptions['onDevice'] }> {
    const isFocus = kind === 'focus' || kind === 'sprint';
    const task = isFocus && taskId ? await this.tasks.findById(taskId) : null;
    const open = task && !task.isConcluded ? task : null;
    const done = { action: 'done', title: 'Concluí' };
    const data: Record<string, unknown> = {
      url: '/',
      // o cronômetro aparece em qualquer sala: tocar no aviso só traz o app para a frente
      stay: true,
      ...(open
        ? {
            buttons: [done],
            actionKey: await this.actions.issue(userId, { subject: 'task', refId: open.id }, now),
          }
        : {}),
    };
    const { title, body } = END_NOTICES[kind];
    const payload: PushPayload = {
      title,
      body,
      tag: 'pomodoro',
      renotify: true,
      data,
      // o "Concluí" precisa dizer qual missão
      ...(open ? { body: `${body} Missão: ${open.name}`, discreet: { body } } : {}),
    };
    if (!endpoint || kind === 'maker') return { payload };
    const more = { action: 'more10', title: 'Mais 10 min' };
    const timer = { kind: isFocus ? 'focus' : 'break', taskId: open?.id ?? null };
    const buttons = open ? [done, more] : [more];
    return { payload, onDevice: { endpoint, data: { buttons, timer, at: now.getTime() } } };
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
