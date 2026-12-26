import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { DayClosing } from '../routine/closing/day-closing.schema';
import { SettingsService } from '../settings/settings.service';
import { AbsenceCalendar } from '../shared/absence/absence-calendar.service';
import { DEFAULT_USER_ID } from '../shared/user/default-user';
import { PushService } from './push.service';

const CHECK_EVERY_MS = 10 * 60 * 1000;

/**
 * Lembrete de "Encerrar o dia" com o app fechado (pendência Q10 da Fase 9): a partir da hora de encerramento, avisa
 * uma vez por dia por Web Push, se o dia ainda não foi encerrado. Com o app aberto, quem lembra é a tela. Como lá, toca
 * mesmo no horário de silêncio e fica quieto na ausência.
 */
@Injectable()
export class ShutdownReminderService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ShutdownReminderService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(DayClosing.name) private readonly closings: Model<DayClosing>,
    private readonly ledger: GameLedgerService,
    private readonly settings: SettingsService,
    private readonly push: PushService,
    private readonly absences: AbsenceCalendar,
  ) {}

  onModuleInit(): void {
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => {
      void this.remindNow().catch((err) => {
        this.logger.warn(`Shutdown reminder error: ${err instanceof Error ? err.message : String(err)}`);
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  async remindNow(userId: string = DEFAULT_USER_ID, now: Date = new Date()): Promise<boolean> {
    const settings = await this.settings.getSettings(userId);
    if (!settings?.pushNotificationsEnabled || settings.notifyShutdown === false) return false;

    const state = await this.ledger.getState(userId);
    const tz = normalizeTzOffset(state.tzOffsetMinutes);
    const localHour = new Date(now.getTime() - tz * 60_000).getUTCHours();
    if (localHour < Number(settings.shutdownHour ?? 22)) return false;

    const day = localDayKey(now, tz);
    if (state.extra?.shutdownPushDay === day) return false;
    if ((await this.absences.away(userId)).has(day)) return false;
    if (await this.closings.exists({ userId, day })) return false;

    const result = await this.push.sendPush(
      userId,
      {
        title: 'Hora de encerrar o dia',
        body: 'Feche os loops e deixe o amanhã preparado.',
        tag: 'shutdown',
        data: { url: '/day' },
      },
      now,
      // a pessoa escolheu a hora, e a de fábrica é a mesma em que o silêncio começa: sem isto, ele nunca sairia
      { chosenTime: true },
    );
    if (result.sent === 0) return false;
    await this.ledger.setExtra(userId, { shutdownPushDay: day });
    return true;
  }
}
