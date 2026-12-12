import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { GameLedgerService } from '../../gamification/services/game-ledger.service';
import { SettingsService } from '../../settings/settings.service';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import type { RecordSignalDto } from '../dto/monitoring.dto';
import {
  classifySignalLocally,
  sanitizeContextSignal,
  type ClassificationSource,
  type SignalClassification,
} from '../rules/signal-sanitizer.util';
import { ContextSignal } from '../schemas/context-signal.schema';
import { MonitoringPrivacyService } from './monitoring-privacy.service';

export type RecordSignalOutcome =
  | {
      recorded: true;
      signal: Record<string, unknown>;
    }
  | {
      recorded: false;
      reason: 'monitoring-disabled' | 'monitoring-paused' | 'denylisted';
      matchedPattern?: string;
    };

@Injectable()
export class MonitoringSignalsService {
  constructor(
    @InjectModel(ContextSignal.name)
    private readonly signalModel: Model<ContextSignal>,
    private readonly privacy: MonitoringPrivacyService,
    private readonly settingsService: SettingsService,
    private readonly ledger: GameLedgerService,
  ) {}

  async getStatus(userId: string = DEFAULT_USER_ID) {
    const settings = await this.settingsService.getSettings(userId);
    return {
      monitoringEnabled: Boolean(settings.monitoringEnabled),
      monitoringPaused: Boolean(settings.monitoringPaused),
      monitoringIntervalMinutes: Number(settings.monitoringIntervalMinutes ?? 30),
      monitoringAiMaxPerDay: Number(settings.monitoringAiMaxPerDay ?? 20),
    };
  }

  async togglePause(userId: string = DEFAULT_USER_ID, paused?: boolean) {
    const current = await this.settingsService.getSettings(userId);
    const next = typeof paused === 'boolean' ? paused : !current.monitoringPaused;
    const updated = await this.settingsService.updateSettings(userId, { monitoringPaused: next });
    return {
      monitoringEnabled: Boolean(updated.monitoringEnabled),
      monitoringPaused: Boolean(updated.monitoringPaused),
      monitoringIntervalMinutes: Number(updated.monitoringIntervalMinutes ?? 30),
      monitoringAiMaxPerDay: Number(updated.monitoringAiMaxPerDay ?? 20),
    };
  }

  async listSignals(userId: string = DEFAULT_USER_ID, limit = 30) {
    const safeLimit = Math.min(100, Math.max(1, Number(limit) || 30));
    return this.signalModel
      .find({ userId })
      .sort({ occurredAt: -1, _id: -1 })
      .limit(safeLimit)
      .lean()
      .exec();
  }

  async recordSignal(
    userId: string = DEFAULT_USER_ID,
    dto: RecordSignalDto,
    opts?: { now?: Date },
  ): Promise<RecordSignalOutcome> {
    const settings = await this.settingsService.getSettings(userId);
    if (!settings.monitoringEnabled) {
      return { recorded: false, reason: 'monitoring-disabled' };
    }
    if (settings.monitoringPaused) {
      return { recorded: false, reason: 'monitoring-paused' };
    }

    const sanitizedTextRes = sanitizeContextSignal(dto.text);
    const sanitizedHintRes = dto.appOrSite ? sanitizeContextSignal(dto.appOrSite) : null;
    if (!sanitizedTextRes.sanitizedText) {
      throw new BadRequestException('O texto do sinal de contexto não pode estar vazio.');
    }

    const extractedHost = sanitizedTextRes.extractedHost ?? sanitizedHintRes?.extractedHost ?? null;
    const appOrSite = sanitizedHintRes?.sanitizedText
      ? sanitizedHintRes.sanitizedText.slice(0, 60)
      : extractedHost
        ? extractedHost.slice(0, 60)
        : null;

    const matchedRule = await this.privacy.resolveForSignal(userId, {
      rawHint: sanitizedHintRes?.sanitizedText ?? dto.appOrSite ?? null,
      sanitizedText: sanitizedTextRes.sanitizedText,
      extractedHost,
    });

    if (matchedRule && matchedRule.recordSignal === false) {
      return {
        recorded: false,
        reason: 'denylisted',
        matchedPattern: matchedRule.pattern,
      };
    }

    const allowAiSnapshot = matchedRule ? Boolean(matchedRule.allowAi) : true;
    let classification: SignalClassification;
    let confidence: number;
    let rationale: string;
    let classificationSource: ClassificationSource;

    if (matchedRule?.forcedLabel) {
      classification = matchedRule.forcedLabel;
      confidence = 1;
      rationale = `Regra de privacidade (${matchedRule.pattern})`;
      classificationSource = 'privacy-rule';
    } else {
      const local = classifySignalLocally(sanitizedTextRes.sanitizedText, dto.categoryHint);
      classification = local.classification;
      confidence = local.confidence;
      rationale = local.rationale;
      classificationSource = 'heuristic';
    }

    const now = opts?.now ?? new Date();
    let tz: number;
    if (typeof dto.tzOffsetMinutes === 'number') {
      tz = normalizeTzOffset(dto.tzOffsetMinutes);
    } else {
      const state = await this.ledger.getState(userId);
      tz = normalizeTzOffset(state.tzOffsetMinutes);
    }
    const dayKey = localDayKey(now, tz);

    const created = await this.signalModel.create({
      userId,
      source: dto.source ?? 'manual',
      sanitizedText: sanitizedTextRes.sanitizedText,
      extractedHost,
      appOrSite,
      categoryHint: dto.categoryHint ?? null,
      activeTaskId: dto.activeTaskId ?? null,
      classification,
      confidence,
      rationale: rationale.slice(0, 240),
      classificationSource,
      allowAiSnapshot,
      dayKey,
      occurredAt: now,
    });

    return {
      recorded: true,
      signal: created.toObject() as unknown as Record<string, unknown>,
    };
  }
}
