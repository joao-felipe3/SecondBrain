import { BadRequestException, Injectable, Logger, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CombatService } from '../../combat/services/combat.service';
import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { GameLedgerService } from '../../gamification/services/game-ledger.service';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import { isMuted } from '../../settings/muted-suggestions';
import { SettingsService } from '../../settings/settings.service';
import { ProtectedWindowService } from '../../shared/protected-window/protected-window.service';
import type { RecordSignalDto } from '../dto/monitoring.dto';
import { DOPAMINE_CATEGORY_LABELS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import { isActiveAt } from '../rules/guardian-schedule.util';
import { sanitizeContextSignal } from '../rules/signal-sanitizer.util';
import { ContextSignal } from '../schemas/context-signal.schema';
import { GuardianConfigService } from './guardian-config.service';
import { IfThenRulesService } from './if-then-rules.service';
import { InterventionEngineService } from './intervention-engine.service';
import { MonitoringPrivacyService } from './monitoring-privacy.service';
import type { GuardianNotice, RecordSignalOutcome } from './monitoring-signals.service';

/** Uma olhada mais curta que isto não conta como interrupção do Bloco Maker. */
export const GUARDIAN_INTERRUPTION_MIN_SECONDS = 60;
/** Sinal atrasado (computador sem rede) entra na conta do dia, mas não gera aviso sobre algo que já passou. */
const FRESH_MS = 10 * 60_000;
const MAX_AGE_MS = 7 * 24 * 60 * 60_000;
const CLOCK_SKEW_MS = 5 * 60_000;
const DUPLICATE_KEY = 11000;

/**
 * Sinais do Guardião do OS (Fase 13, itens 5 e 6). Guarda só categoria, duração e horário: o texto que o cliente
 * mandar é ignorado, e o domínio ou app só fica com o opt-in `shareDetails`. Nunca usa IA.
 */
@Injectable()
export class GuardianSignalsService {
  private readonly logger = new Logger(GuardianSignalsService.name);

  constructor(
    @InjectModel(ContextSignal.name) private readonly signalModel: Model<ContextSignal>,
    private readonly config: GuardianConfigService,
    private readonly privacy: MonitoringPrivacyService,
    private readonly settings: SettingsService,
    private readonly ledger: GameLedgerService,
    private readonly rules: IfThenRulesService,
    private readonly interventions: InterventionEngineService,
    private readonly pomodoro: PomodoroService,
    private readonly combat: CombatService,
    @Optional() private readonly protectedWindows?: ProtectedWindowService,
  ) {}

  async record(
    userId: string,
    dto: RecordSignalDto,
    now: Date = new Date(),
  ): Promise<RecordSignalOutcome> {
    const settings = await this.settings.getSettings(userId);
    if (!settings.monitoringEnabled) return { recorded: false, reason: 'monitoring-disabled' };
    if (settings.monitoringPaused) return { recorded: false, reason: 'monitoring-paused' };

    const { dopamineCategory: category, durationSeconds } = dto;
    if (!category || !durationSeconds) {
      throw new BadRequestException('Um sinal do Guardião precisa da categoria e da duração.');
    }
    const occurredAt = this.startOf(dto, durationSeconds, now);

    const config = await this.config.get(userId);
    const configured = config.categories.find((c) => c.id === category);
    if (!configured?.enabled) return { recorded: false, reason: 'category-disabled' };

    const hint = dto.appOrSite ? sanitizeContextSignal(dto.appOrSite) : null;
    const place = hint?.extractedHost ?? hint?.sanitizedText ?? null;
    if (place) {
      const rule = await this.privacy.resolveForSignal(userId, {
        rawHint: place,
        sanitizedText: place,
        extractedHost: hint?.extractedHost ?? null,
      });
      if (rule?.recordSignal === false) {
        return { recorded: false, reason: 'denylisted', matchedPattern: rule.pattern };
      }
    }

    const tz =
      typeof dto.tzOffsetMinutes === 'number'
        ? dto.tzOffsetMinutes
        : (await this.ledger.getState(userId)).tzOffsetMinutes;
    const dayKey = localDayKey(occurredAt, normalizeTzOffset(tz));
    const label = DOPAMINE_CATEGORY_LABELS[category];

    let signal: Record<string, unknown>;
    try {
      const created = await this.signalModel.create({
        userId,
        source: 'os-guardian',
        sanitizedText: `Fonte de dopamina: ${label}`,
        appOrSite: config.shareDetails && place ? place.slice(0, 60) : null,
        activeTaskId: dto.activeTaskId ?? null,
        classification: 'distracted',
        confidence: 1,
        rationale: 'Está na sua lista de fontes de dopamina.',
        classificationSource: 'guardian',
        allowAiSnapshot: false,
        dopamineCategory: category,
        durationSeconds,
        clientEventId: dto.clientEventId ?? null,
        continuation: dto.continuation === true,
        dayKey,
        occurredAt,
      });
      signal = created.toObject() as unknown as Record<string, unknown>;
    } catch (error) {
      if ((error as { code?: number })?.code === DUPLICATE_KEY) {
        return { recorded: false, reason: 'duplicate' };
      }
      throw error;
    }

    const notices: GuardianNotice[] = [];
    // o sinal já está gravado: um aviso que falhe não pode fazer o cliente reenviar
    try {
      const isNewVisit = dto.continuation !== true;
      if (isNewVisit) {
        await this.markInterruption(userId, { category, durationSeconds, occurredAt });
      }
      const endedAt = occurredAt.getTime() + durationSeconds * 1000;
      const isFresh = now.getTime() - endedAt <= FRESH_MS;
      // quem interrompe e cobra a Sanidade é o combate, uma vez só (ADR-023). Vale em qualquer horário, como o bloqueio
      // suave: foi a pessoa que começou o foco
      if (isFresh && isNewVisit && durationSeconds >= GUARDIAN_INTERRUPTION_MIN_SECONDS) {
        await this.combat.breakByDistraction(userId, occurredAt, now);
      }
      const windows = await this.config.windowsFor(userId, config.schedule, tz, now);
      if (await this.canNotifyNow(userId, windows, isFresh, now)) {
        if (isNewVisit) await this.rules.evaluateTrigger(userId, 'dopamine-source', { category });
        if (configured.dailyQuotaMinutes) {
          const used = await this.usedSeconds(userId, dayKey, category);
          const crossed = await this.rules.evaluateQuota(userId, {
            category,
            usedBefore: used - durationSeconds,
            used,
            quota: configured.dailyQuotaMinutes * 60,
            isDefaultMuted: isMuted(settings, 'quota-notice'),
          });
          for (const { title, message } of crossed) {
            notices.push({
              // a regra é escrita pela pessoa, e este aviso aparece por cima de qualquer programa
              title: settings.privateMode ? `${label}: aviso da cota de hoje` : title,
              message: settings.privateMode ? 'É só para você saber: a escolha é sua.' : message,
              category,
              usedMinutes: Math.floor(used / 60),
              quotaMinutes: configured.dailyQuotaMinutes,
            });
          }
        }
        if (isNewVisit) await this.interventions.detectDistractionStreak(userId);
      }
    } catch (error) {
      this.logger.warn(`Sinal do Guardião gravado, mas sem os avisos: ${String(error)}`);
    }
    return { recorded: true, signal, ...(notices.length ? { notices } : {}) };
  }

  /** O tempo de hoje em cada categoria que teve algum. */
  async usageOf(
    userId: string,
    tzOffsetMinutes: number,
    now: Date = new Date(),
  ): Promise<Partial<Record<DopamineCategoryId, number>>> {
    const dayKey = localDayKey(now, normalizeTzOffset(tzOffsetMinutes));
    const rows = await this.signalModel.aggregate<{ _id: DopamineCategoryId; total: number }>([
      { $match: { userId: String(userId), dayKey, source: 'os-guardian' } },
      { $group: { _id: '$dopamineCategory', total: { $sum: '$durationSeconds' } } },
    ]);
    return Object.fromEntries(rows.map((row) => [row._id, row.total]));
  }

  /** Quanto tempo a categoria já somou no dia local. */
  async usedSeconds(userId: string, dayKey: string, category: DopamineCategoryId): Promise<number> {
    const [row] = await this.signalModel.aggregate<{ total: number }>([
      { $match: { userId, dayKey, dopamineCategory: category } },
      { $group: { _id: null, total: { $sum: '$durationSeconds' } } },
    ]);
    return row?.total ?? 0;
  }

  /** O Bloco Maker só chega ao backend quando termina: aqui ele recebe os sinais que já tinham chegado. */
  async markInterruptionsOfSession(userId: string, startedAt: Date, endedAt: Date): Promise<void> {
    const signals = await this.signalModel
      .find({
        userId,
        source: 'os-guardian',
        continuation: { $ne: true },
        occurredAt: { $gte: startedAt, $lte: endedAt },
        durationSeconds: { $gte: GUARDIAN_INTERRUPTION_MIN_SECONDS },
      })
      .sort({ occurredAt: 1 })
      .limit(20)
      .lean()
      .exec();
    for (const s of signals) {
      if (!s.dopamineCategory) continue;
      await this.markInterruption(userId, {
        category: s.dopamineCategory,
        durationSeconds: s.durationSeconds ?? 0,
        occurredAt: s.occurredAt,
      });
    }
  }

  /** Registra no fluxo da Fase 9. O foco em andamento é com o `CombatService` (ADR-023). */
  private async markInterruption(
    userId: string,
    visit: { category: DopamineCategoryId; durationSeconds: number; occurredAt: Date },
  ): Promise<void> {
    if (visit.durationSeconds < GUARDIAN_INTERRUPTION_MIN_SECONDS) return;
    await this.pomodoro.addGuardianInterruption(userId, {
      at: visit.occurredAt,
      note: DOPAMINE_CATEGORY_LABELS[visit.category],
    });
  }

  private async canNotifyNow(
    userId: string,
    windows: Parameters<typeof isActiveAt>[0],
    isFresh: boolean,
    now: Date,
  ): Promise<boolean> {
    if (!isFresh || !isActiveAt(windows, now)) return false;
    if (!this.protectedWindows) return true;
    const status = await this.protectedWindows.isActiveAt(userId, now).catch(() => null);
    return !(status?.active && status.silenceGuardian);
  }

  private startOf(dto: RecordSignalDto, durationSeconds: number, now: Date): Date {
    if (!dto.occurredAt) return new Date(now.getTime() - durationSeconds * 1000);
    const start = new Date(dto.occurredAt);
    const end = start.getTime() + durationSeconds * 1000;
    if (end > now.getTime() + CLOCK_SKEW_MS || now.getTime() - start.getTime() > MAX_AGE_MS) {
      throw new BadRequestException('O horário do sinal está no futuro ou é antigo demais.');
    }
    return start;
  }
}
