import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { ContextSignal } from '../schemas/context-signal.schema';
import {
  IfThenRule,
  type IfThenActionType,
  type IfThenTriggerType,
} from '../schemas/if-then-rule.schema';
import { InterventionLog, type InterventionStatus } from '../schemas/intervention-log.schema';

export interface CreateInterventionInput {
  userId: string;
  ruleId?: string | null;
  triggerType: IfThenTriggerType;
  actionType: IfThenActionType;
  title: string;
  message: string;
  suggestedTaskId?: string | null;
  suggestedTaskName?: string | null;
  sprintMinutes?: number;
}

@Injectable()
export class InterventionEngineService {
  constructor(
    @InjectModel(InterventionLog.name)
    private readonly logModel: Model<InterventionLog>,
    @InjectModel(ContextSignal.name)
    private readonly signalModel: Model<ContextSignal>,
    @InjectModel(IfThenRule.name)
    private readonly ruleModel: Model<IfThenRule>,
    private readonly tasks: TaskRepository,
  ) {}

  /** Seleciona tarefa difícil aberta prioritária para sugerir desbloqueio em 5 min. */
  async pickHardOpenTask(userId: string): Promise<TaskRecord | null> {
    const open = (
      await this.tasks.find(
        { concluded: false, shelved: false },
        {
          sort: [
            ['priority', -1],
            ['deadline', 1],
          ],
          limit: 50,
        },
      )
    ).filter((t) => (t.userId ?? DEFAULT_USER_ID) === userId);
    if (!open.length) return null;
    const scored = [...open].sort((a, b) => {
      const scoreA = (a.postponeCount ?? 0) * 3 + (a.difficult ?? 1) * 2 + (a.priority ?? 1);
      const scoreB = (b.postponeCount ?? 0) * 3 + (b.difficult ?? 1) * 2 + (b.priority ?? 1);
      return scoreB - scoreA;
    });
    return scored[0] ?? null;
  }

  /** Verifica se há combate/foco ativo para perguntar gentilmente antes de interromper. */
  async hasActiveFocus(userId: string): Promise<boolean> {
    const doing = await this.tasks.find({ status: 'doing', concluded: false }, { limit: 10 });
    return doing.some((t) => (t.userId ?? DEFAULT_USER_ID) === userId);
  }

  /**
   * Cria intervenção leve e não punitiva. Nunca aplica dano nem dispara combo-breaker.
   */
  async createIntervention(input: CreateInterventionInput) {
    const recentSame = await this.logModel
      .findOne({
        userId: input.userId,
        triggerType: input.triggerType,
        status: { $in: ['pending', 'snoozed'] },
      })
      .lean()
      .exec();
    if (recentSame) return recentSame;

    let taskId = input.suggestedTaskId ?? null;
    let taskName = input.suggestedTaskName ?? null;
    if (!taskId && input.actionType === 'suggest-5min-sprint') {
      const picked = await this.pickHardOpenTask(input.userId);
      taskId = picked?._id ?? null;
      taskName = picked?.name ?? null;
    }

    const activeCombatWarning = await this.hasActiveFocus(input.userId);
    const created = await this.logModel.create({
      userId: input.userId,
      ruleId: input.ruleId ?? null,
      triggerType: input.triggerType,
      actionType: input.actionType,
      title: input.title.slice(0, 100),
      message: input.message.slice(0, 240),
      suggestedTaskId: taskId,
      suggestedTaskName: taskName,
      sprintMinutes: Math.max(1, Math.min(30, Number(input.sprintMinutes ?? 5))),
      status: 'pending',
      snoozedUntil: null,
      activeCombatWarning,
      occurredAt: new Date(),
    });
    return created.toObject();
  }

  /** Detecta sequência contínua de distrações (>= 2 seguidas) e sugere retomada gentil. */
  async detectDistractionStreak(userId: string) {
    const recent = await this.signalModel
      .find({ userId })
      .sort({ occurredAt: -1 })
      .limit(3)
      .select({ classification: 1, occurredAt: 1 })
      .lean()
      .exec();

    if (recent.length < 2) return null;
    let streak = 0;
    for (const s of recent) {
      if (s.classification === 'distracted') streak += 1;
      else break;
    }
    if (streak < 2) return null;

    // Respeita cooldown de 45 min entre intervenções automáticas de distração
    const cooldownSince = new Date(Date.now() - 45 * 60_000);
    const recentAuto = await this.logModel
      .findOne({
        userId,
        triggerType: 'distraction-streak',
        occurredAt: { $gte: cooldownSince },
      })
      .lean()
      .exec();
    if (recentAuto) return null;

    // Verifica se há regra Se-Então customizada para distraction-streak
    const customRule = await this.ruleModel
      .findOne({ userId, enabled: true, 'trigger.type': 'distraction-streak' })
      .lean()
      .exec();

    if (customRule) {
      if ((customRule.trigger.minStreak ?? 2) > streak) return null;
      if (
        customRule.lastTriggeredAt &&
        Date.now() - new Date(customRule.lastTriggeredAt).getTime() < customRule.cooldownMinutes * 60_000
      ) {
        return null;
      }
      await this.ruleModel.updateOne({ _id: customRule._id }, { $set: { lastTriggeredAt: new Date() } });
      return this.createIntervention({
        userId,
        ruleId: String(customRule._id),
        triggerType: 'distraction-streak',
        actionType: customRule.action.type,
        title: customRule.name,
        message: customRule.action.message,
        sprintMinutes: customRule.action.sprintMinutes ?? 5,
      });
    }

    return this.createIntervention({
      userId,
      triggerType: 'distraction-streak',
      actionType: 'suggest-5min-sprint',
      title: 'Pausa para respirar e retomar?',
      message: 'Notamos dois momentos seguidos fora de foco. Que tal destravar 5 minutos sem pressão?',
      sprintMinutes: 5,
    });
  }

  async listPending(userId: string) {
    const now = new Date();
    return this.logModel
      .find({
        userId,
        $or: [{ status: 'pending' }, { status: 'snoozed', snoozedUntil: { $lte: now } }],
      })
      .sort({ occurredAt: -1 })
      .limit(10)
      .lean()
      .exec();
  }

  async snooze(userId: string, interventionId: string, minutes = 60) {
    const snoozedUntil = new Date(Date.now() + Math.max(5, minutes) * 60_000);
    return this.logModel
      .findOneAndUpdate(
        { _id: interventionId, userId },
        { $set: { status: 'snoozed', snoozedUntil } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
  }

  async updateStatus(
    userId: string,
    interventionId: string,
    status: Extract<InterventionStatus, 'dismissed' | 'accepted'>,
  ) {
    return this.logModel
      .findOneAndUpdate(
        { _id: interventionId, userId },
        { $set: { status, snoozedUntil: null } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
  }
}
