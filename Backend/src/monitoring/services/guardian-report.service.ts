import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import {
  buildGuardianReport,
  reportRange,
  type GuardianReport,
  type ReportSignal,
} from '../rules/guardian-report.util';
import type { InterventionStatus } from '../rules/intervention-types';
import { ContextSignal } from '../schemas/context-signal.schema';
import { InterventionLog } from '../schemas/intervention-log.schema';
import { IfThenRulesService } from './if-then-rules.service';

export interface GuardianHistoryItem {
  id: string;
  occurredAt: string;
  /** Regra, bloqueio ou cota que levou a isto. */
  title: string;
  message: string;
  triggerType: string;
  actionType: string;
  status: InterventionStatus;
}

export const MAX_HISTORY = 100;

/** Leituras do que o Guardião viu e fez: o relatório da semana e o histórico (itens 11 e 20). */
@Injectable()
export class GuardianReportService {
  constructor(
    @InjectModel(ContextSignal.name) private readonly signals: Model<ContextSignal>,
    @InjectModel(InterventionLog.name) private readonly logs: Model<InterventionLog>,
    private readonly rules: IfThenRulesService,
    private readonly pomodoro: PomodoroService,
  ) {}

  async week(userId: string, tzOffsetMinutes: number, now: Date = new Date()): Promise<GuardianReport> {
    const { from, to, previousFrom } = reportRange(now, tzOffsetMinutes);
    const [signals, rules, sessions] = await Promise.all([
      this.signals
        .find({
          userId: String(userId),
          source: 'os-guardian',
          dayKey: { $gte: previousFrom, $lte: to },
        })
        .select({ dopamineCategory: 1, durationSeconds: 1, occurredAt: 1, dayKey: 1, continuation: 1 })
        .lean()
        .exec(),
      this.rules.list(userId),
      this.pomodoro.list(userId, { from: `${from}T00:00:00.000Z` }),
    ]);
    return buildGuardianReport({
      signals: signals as unknown as ReportSignal[],
      sessions: sessions.map(({ kind, startedAt, endedAt }) => ({
        kind,
        startedAt: new Date(startedAt),
        endedAt: new Date(endedAt),
      })),
      rules,
      now,
      tzOffsetMinutes,
    });
  }

  async history(userId: string, limit = 50): Promise<GuardianHistoryItem[]> {
    const rows = await this.logs
      .find({ userId: String(userId), origin: 'os-guardian' })
      .sort({ occurredAt: -1 })
      .limit(Math.min(MAX_HISTORY, Math.max(1, limit)))
      .lean()
      .exec();
    return rows.map((row) => ({
      id: String(row._id),
      occurredAt: new Date(row.occurredAt).toISOString(),
      title: row.title,
      message: row.message,
      triggerType: row.triggerType,
      actionType: row.actionType,
      status: row.status,
    }));
  }
}
