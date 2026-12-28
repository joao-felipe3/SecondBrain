import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { EffortLog } from '../../gamification/schemas/effort-log.schema';
import { CharacterService } from '../../gamification/services/character.service';
import { isMuted } from '../../settings/muted-suggestions';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import {
  FLOW_LEVELING_TUNING,
  evaluateFlowLeveling,
  feedbackScore,
  rpeFlowScore,
  type FlowLevelingEvaluation,
  type FlowSignalInput,
  type FlowVerdict,
} from '../rules/flow-leveling.util';
import { FlowFeedback } from '../schemas/flow-feedback.schema';

const DAY_MS = 86_400_000;

export interface RecentFlowFeedback {
  taskId: string;
  taskName: string | null;
  verdict: FlowVerdict;
  difficulty: number | null;
  day: string;
}

export interface FlowLevelingView extends FlowLevelingEvaluation {
  enabled: boolean;
  recentFeedback: RecentFlowFeedback[];
}

export interface FlowFeedbackInput {
  taskId: string;
  verdict: FlowVerdict;
  difficulty?: number | null;
}

/** Nivelamento dinâmico para Flow e auditoria das recomendações (Fase 16, itens 18 e 21). */
@Injectable()
export class FlowLevelingService {
  constructor(
    @InjectModel(FlowFeedback.name) private readonly feedbacks: Model<FlowFeedback>,
    @InjectModel(EffortLog.name) private readonly effortLogs: Model<EffortLog>,
    private readonly tasks: TaskRepository,
    private readonly character: CharacterService,
    private readonly settings: SettingsService,
  ) {}

  async view(userId: string, now: Date = new Date()): Promise<FlowLevelingView> {
    const cutoff = new Date(now.getTime() - FLOW_LEVELING_TUNING.windowDays * DAY_MS);
    const [settings, rows, effortRows, recentTasks] = await Promise.all([
      this.settings.getSettings(userId).catch(() => null),
      this.feedbacks
        .find({ userId: { $eq: userId }, forgotten: { $ne: true }, occurredAt: { $gte: cutoff } })
        .sort({ occurredAt: -1 })
        .limit(100)
        .lean(),
      this.effortLogs
        .find({ userId: { $eq: userId }, rpe: { $ne: null }, occurredAt: { $gte: cutoff } })
        .select({ rpe: 1, difficulty: 1, occurredAt: 1 })
        .sort({ occurredAt: -1 })
        .limit(100)
        .lean(),
      this.tasks.find({ finishedBetween: { from: cutoff, to: now } }),
    ]);

    const signals: FlowSignalInput[] = [];
    for (const row of rows) {
      signals.push({
        source: 'feedback',
        value: feedbackScore(row.verdict),
        at: new Date(row.occurredAt),
        difficulty: row.difficulty ?? null,
        verdict: row.verdict,
      });
    }
    for (const row of effortRows) {
      if (row.rpe === null || row.rpe === undefined) continue;
      signals.push({
        source: 'rpe',
        value: rpeFlowScore(row.rpe),
        at: new Date(row.occurredAt),
        difficulty: row.difficulty ?? null,
      });
    }
    for (const task of recentTasks) {
      if (task.kind === 'upkeep' || !task.statusUpdatedAt) continue;
      const postpones = Number(task.postponeCount ?? 0);
      const planned = Number(task.pomodorosPlanned ?? 0);
      const did = Number(task.pomodorosDid ?? 0);
      const overran = planned > 0 && did >= planned * 1.8;
      if (postpones >= 2 || overran) {
        signals.push({
          source: 'friction',
          value: 0.7,
          at: new Date(task.statusUpdatedAt),
          difficulty: task.difficult ?? null,
        });
      }
    }

    const evaluation = evaluateFlowLeveling(signals, now);
    return {
      ...evaluation,
      enabled: !isMuted(settings, 'flow-leveling'),
      recentFeedback: rows.slice(0, 5).map((r) => ({
        taskId: r.taskId,
        taskName: r.taskName ?? null,
        verdict: r.verdict,
        difficulty: r.difficulty ?? null,
        day: r.day,
      })),
    };
  }

  /** Registra ou atualiza a correção "foi fácil / na medida / foi difícil" de uma tarefa hoje. */
  async recordFeedback(
    userId: string,
    input: FlowFeedbackInput,
    now: Date = new Date(),
  ): Promise<FlowLevelingView> {
    const [task, tz] = await Promise.all([
      this.tasks.findById(input.taskId).catch(() => null),
      this.character.tzOf(userId),
    ]);
    const day = localDayKey(now, tz);
    const difficulty = input.difficulty ?? task?.difficult ?? null;
    await this.feedbacks.updateOne(
      { userId: { $eq: userId }, taskId: { $eq: String(input.taskId) }, day },
      {
        $set: {
          taskName: task?.name ?? null,
          projectId: task?.project ?? null,
          difficulty,
          pomodorosPlanned: task?.pomodorosPlanned ?? null,
          verdict: input.verdict,
          occurredAt: now,
          forgotten: false,
        },
      },
      { upsert: true },
    );
    return this.view(userId, now);
  }

  /** Zera a calibração (rollback seguro: marca respostas como esquecidas). */
  async forget(userId: string, now: Date = new Date()): Promise<FlowLevelingView> {
    await this.feedbacks.updateMany(
      { userId: { $eq: userId }, forgotten: { $ne: true } },
      { $set: { forgotten: true } },
    );
    return this.view(userId, now);
  }
}
