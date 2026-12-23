import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RewardPassesService } from '../../gamification/services/reward-passes.service';
import { SourceLockService } from '../../gamification/services/source-lock.service';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import {
  buildGuardianReport,
  reportRange,
  type GuardianWeek,
  type LockWeek,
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
    private readonly passes: RewardPassesService,
    private readonly lock: SourceLockService,
  ) {}

  async week(userId: string, tzOffsetMinutes: number, now: Date = new Date()): Promise<GuardianWeek> {
    const { from, to, previousFrom } = reportRange(now, tzOffsetMinutes);
    const [signals, rules, sessions, lock] = await Promise.all([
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
      this.lockWeek(userId, from, now),
    ]);
    const report = buildGuardianReport({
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
    return { ...report, lock };
  }

  private async lockWeek(userId: string, from: string, now: Date): Promise<LockWeek | null> {
    const [passes, releases, isOn] = await Promise.all([
      this.passes.totalsSince(userId, from, now),
      this.lock.releasesSince(userId, from),
      this.lock.isOn(userId, now),
    ]);
    const emergencies = releases.filter((release) => release.kind === 'emergency').length;
    if (!isOn && !passes.minutes && !passes.free && !emergencies) return null;
    return { passMinutes: passes.minutes, freePasses: passes.free, emergencies };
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
