import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { PushService, type PushPayload } from '../notifications-push/push.service';
import { DueItem } from './due-item.schema';
import { noticeOf, whenText } from './due-item.util';

const CHECK_EVERY_MS = 10 * 60_000;
/** Vencimento é assunto do dia: não chega de madrugada. */
const FIRST_HOUR = 9;
const LAST_HOUR = 21;
/** O aparelho não respondeu, ou o tempo protegido segurou: a próxima volta tenta de novo. */
const TRY_AGAIN = ['unreachable', 'refused', 'protected-window'];
const NAMES_SHOWN = 3;

/**
 * Avisa os vencimentos: com a antecedência escolhida e, se continuar em aberto, no dia. Vários no mesmo dia saem num aviso
 * só. O que já saiu fica marcado no registro, então nada se perde nem se repete se o servidor ficou desligado.
 */
@Injectable()
export class DueNoticesService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(DueNoticesService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(DueItem.name) private readonly model: Model<DueItem>,
    private readonly push: PushService,
    private readonly ledger: GameLedgerService,
  ) {}

  onApplicationBootstrap(): void {
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => void this.tick(), CHECK_EVERY_MS);
    void this.tick();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    try {
      await this.sweep();
    } catch (error) {
      this.logger.warn(`Vencimentos: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /** Devolve quantas pessoas receberam aviso. */
  async sweep(now: Date = new Date()): Promise<number> {
    let told = 0;
    for (const userId of await this.model.distinct('userId')) {
      if (await this.tell(String(userId), now)) told += 1;
    }
    return told;
  }

  private async tell(userId: string, now: Date): Promise<boolean> {
    const tz = normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
    const hour = new Date(now.getTime() - tz * 60_000).getUTCHours();
    if (hour < FIRST_HOUR || hour >= LAST_HOUR) return false;

    const today = localDayKey(now, tz);
    const items = await this.model
      .find({ userId: { $eq: userId }, $or: [{ everyMonths: { $ne: null } }, { doneOn: null }] })
      .sort({ dueOn: 1 })
      .lean<DueItem[]>();
    const due = items.flatMap((item) => {
      const key = noticeOf(item, today);
      return key ? [{ item, key }] : [];
    });
    if (!due.length) return false;

    const { sent, reason } = await this.push.sendPush(
      userId,
      this.payloadOf(
        due.map(({ item }) => item),
        today,
      ),
      now,
      // a pessoa escolheu a antecedência, e uma conta não para nas férias: vale também na ausência
      { chosenTime: true },
    );
    if (!sent && reason && TRY_AGAIN.includes(reason)) return false;
    for (const { item, key } of due) {
      // só marca o que avisou: a pessoa pode ter mudado a data enquanto o aviso saía
      await this.model.updateOne({ _id: item._id, dueOn: item.dueOn }, { $set: { noticed: key } });
    }
    return sent > 0;
  }

  private payloadOf(items: DueItem[], today: string): PushPayload {
    const [first] = items;
    const lines = items
      .slice(0, NAMES_SHOWN)
      .map(({ name, dueOn }) => `${name} ${whenText(dueOn, today)}`);
    if (items.length > NAMES_SHOWN) lines.push(`e mais ${items.length - NAMES_SHOWN}`);
    const single = items.length === 1;
    return {
      title: single ? `${first.name} ${whenText(first.dueOn, today)}` : `${items.length} vencimentos`,
      body: single ? (first.note ?? 'Abra para ver ou marcar como resolvido.') : lines.join(' · '),
      tag: 'due-items',
      data: { url: '/calendar?vencimentos=1' },
      discreet: single
        ? { title: 'Vencimento', body: 'Um registro seu está para vencer.' }
        : { body: 'Você tem vencimentos chegando.' },
    };
  }
}
