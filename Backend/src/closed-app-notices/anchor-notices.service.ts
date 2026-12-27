import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { runsBackgroundWork } from '../config/env';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { PushService, mayArriveLater, type PushPayload } from '../notifications-push/push.service';
import { AnchorService, type AnchorView } from '../routine/anchor.service';
import { minuteOfDay } from '../routine/anchor.util';
import { RoutineService } from '../routine/routine.service';
import { clockOf, segmentsAround } from '../routine/routine.util';
import { SettingsService } from '../settings/settings.service';
import { JobQueue } from '../shared/jobs/job-queue.service';
import { NoticeActionsService } from './notice-actions.service';
import { ANCHOR_JOB } from './notice-jobs';

const CHECK_EVERY_MS = 30_000;
/** Se o servidor estava desligado na hora, o aviso ainda serve por este tempo. */
const LATE_MINUTES = 10;

/**
 * Avisa que a hora de uma âncora chegou (Fase 17, itens 16 e 30). A âncora é relida na entrega: respondida antes da
 * hora, mudada, tirada da rotina ou num dia de ausência, ela não avisa.
 */
@Injectable()
export class AnchorNoticesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AnchorNoticesService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly routine: RoutineService,
    private readonly anchors: AnchorService,
    private readonly ledger: GameLedgerService,
    private readonly settings: SettingsService,
    private readonly push: PushService,
    private readonly queue: JobQueue,
    private readonly actions: NoticeActionsService,
  ) {}

  onModuleInit(): void {
    this.queue.register(ANCHOR_JOB, ({ userId, day, blockId, again }) =>
      this.deliver(String(userId), String(day), String(blockId), new Date(), again === true),
    );
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        this.logger.warn(`Âncoras: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Põe na fila as âncoras que acabaram de começar. */
  async sweep(now: Date = new Date()): Promise<void> {
    for (const userId of await this.routine.anchorOwners()) {
      const { pushNotificationsEnabled, notifyAnchors } = await this.settings.getSettings(userId);
      if (!pushNotificationsEnabled || notifyAnchors === 'off') continue;
      const { day, minute } = await this.localTime(userId, now);
      const starting = segmentsAround(await this.routine.inForce(userId, day), day).filter(
        ({ isAnchor, start }) =>
          isAnchor && start >= 0 && start <= minute && minute < start + LATE_MINUTES,
      );
      for (const { blockId, start } of starting) {
        const key = `${userId}:${day}:${blockId}:${start}`;
        await this.queue.add(ANCHOR_JOB, key, { userId, day, blockId }, now);
      }
      if (starting.length) this.queue.wake();
    }
  }

  /** `again`: a pessoa pediu "Mais 10 min", e o atraso é dela. */
  async deliver(
    userId: string,
    day: string,
    blockId: string,
    now: Date = new Date(),
    again = false,
  ): Promise<void> {
    const { notifyAnchors } = await this.settings.getSettings(userId);
    const { tz, minute } = await this.localTime(userId, now, day);
    const { anchors } = await this.anchors.day(userId, day, tz, now);
    const anchor = anchors.find((one) => one.blockId === blockId);
    if (anchor?.status !== 'due' || (!again && minute >= anchor.start + LATE_MINUTES)) return;
    const open = anchor.stack.filter((task) => !task.concluded).map(({ name }) => name);
    if (notifyAnchors === 'off' || (notifyAnchors === 'with-tasks' && !open.length)) return;

    const payload = this.payloadOf(anchor, open);
    const about = { subject: 'anchor' as const, refId: blockId, day };
    Object.assign(payload.data!, {
      buttons: [
        { action: 'done', title: 'Concluí' },
        { action: 'later', title: 'Mais 10 min' },
      ],
      actionKey: await this.actions.issue(userId, about, now),
    });
    const result = await this.push.sendPush(userId, payload, now, {
      // a hora é da rotina que a pessoa montou: vale também dentro do horário de silêncio
      chosenTime: true,
      ttlSeconds: (anchor.end - minute) * 60,
    });
    if (mayArriveLater(result)) throw new Error(`O aviso não saiu: ${result.reason}`);
  }

  private async localTime(userId: string, now: Date, on?: string) {
    const tz = normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
    const day = on ?? localDayKey(now, tz);
    return { tz, day, minute: minuteOfDay(now, day, tz) };
  }

  private payloadOf({ blockId, name, start }: AnchorView, open: string[]): PushPayload {
    const title = `${name} · ${clockOf(start)}`;
    const data: Record<string, unknown> = { url: `/day?anchor=${blockId}` };
    const about = { tag: `anchor-${blockId}`, renotify: true, data };
    if (!open.length) return { title, body: 'Toque para marcar quando acontecer.', ...about };
    return {
      title,
      body: `Depois: ${open.join(' · ')}`,
      ...about,
      // o modo privado esconde as tarefas, e não a âncora nem a contagem
      discreet: {
        body: open.length === 1 ? '1 tarefa espera por ela.' : `${open.length} tarefas esperam por ela.`,
      },
    };
  }
}
