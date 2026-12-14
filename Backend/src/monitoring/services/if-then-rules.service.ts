import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  DomainEvents,
  OnDomainEvent,
  PomodoroSessionLoggedEvent,
  TaskPostponedEvent,
} from '../../shared/events';
import {
  IfThenRule,
  type IfThenAction,
  type IfThenTrigger,
  type IfThenTriggerType,
} from '../schemas/if-then-rule.schema';
import { InterventionEngineService } from './intervention-engine.service';

export interface IfThenTriggerContext {
  taskId?: string;
  taskName?: string;
  postponeCount?: number;
  rating?: number;
  hhmm?: string;
  streak?: number;
}

@Injectable()
export class IfThenRulesService {
  constructor(
    @InjectModel(IfThenRule.name)
    private readonly ruleModel: Model<IfThenRule>,
    private readonly interventions: InterventionEngineService,
  ) {}

  async list(userId: string) {
    return this.ruleModel.find({ userId }).sort({ createdAt: -1 }).lean().exec();
  }

  async create(
    userId: string,
    dto: {
      name: string;
      trigger: IfThenTrigger;
      action: IfThenAction;
      cooldownMinutes?: number;
      enabled?: boolean;
    },
  ) {
    const doc = await this.ruleModel.create({
      userId,
      name: dto.name.trim().slice(0, 100),
      trigger: dto.trigger,
      action: dto.action,
      cooldownMinutes: Math.max(5, Math.min(1440, dto.cooldownMinutes ?? 60)),
      enabled: dto.enabled ?? true,
      lastTriggeredAt: null,
    });
    return doc.toObject();
  }

  async update(
    userId: string,
    ruleId: string,
    patch: Partial<{
      name: string;
      trigger: IfThenTrigger;
      action: IfThenAction;
      cooldownMinutes: number;
      enabled: boolean;
    }>,
  ) {
    const rule = await this.ruleModel.findOne({ _id: String(ruleId), userId: String(userId) }).exec();
    if (!rule) return null;
    // o pedido não entra na consulta: só os campos enviados são aplicados ao documento
    const changes = Object.entries(patch).filter(([, value]) => value !== undefined);
    rule.set(Object.fromEntries(changes));
    await rule.save();
    return rule.toObject();
  }

  async remove(userId: string, ruleId: string) {
    await this.ruleModel.deleteOne({ _id: String(ruleId), userId: String(userId) }).exec();
    return { deleted: true };
  }

  @OnDomainEvent(DomainEvents.TaskPostponed)
  async onTaskPostponed(event: TaskPostponedEvent) {
    await this.evaluateTrigger(event.userId, 'task-postponed', {
      taskId: typeof event.task._id === 'string' ? event.task._id : undefined,
      taskName: typeof event.task.name === 'string' ? event.task.name : undefined,
      postponeCount: event.postponeCount,
    });
  }

  @OnDomainEvent(DomainEvents.PomodoroSessionLogged)
  async onPomodoroSessionLogged(event: PomodoroSessionLoggedEvent) {
    const { session, userId } = event;
    if (session.completed) return;
    if (session.kind === 'short-break' || session.kind === 'long-break') return;
    await this.evaluateTrigger(userId, 'focus-interrupted', {
      taskId: session.taskId ?? undefined,
    });
  }

  async evaluateTrigger(userId: string, triggerType: IfThenTriggerType, ctx: IfThenTriggerContext = {}) {
    const rules = await this.ruleModel
      .find({ userId, enabled: true, 'trigger.type': triggerType })
      .exec();
    const nowMs = Date.now();
    const created: unknown[] = [];

    for (const rule of rules) {
      if (
        rule.lastTriggeredAt &&
        nowMs - new Date(rule.lastTriggeredAt).getTime() < rule.cooldownMinutes * 60_000
      ) {
        continue;
      }

      if (triggerType === 'task-postponed') {
        const min = rule.trigger.minPostpones ?? 2;
        if ((ctx.postponeCount ?? 0) < min) continue;
      }
      if (triggerType === 'low-checkin') {
        const maxR = rule.trigger.maxRating ?? 2;
        if (typeof ctx.rating === 'number' && ctx.rating > maxR) continue;
      }
      if (triggerType === 'time-of-day' && rule.trigger.hhmm && ctx.hhmm) {
        if (rule.trigger.hhmm !== ctx.hhmm) continue;
      }

      rule.lastTriggeredAt = new Date(nowMs);
      await rule.save();

      const item = await this.interventions.createIntervention({
        userId,
        ruleId: String(rule._id),
        triggerType,
        actionType: rule.action.type,
        title: rule.name,
        message: rule.action.message,
        suggestedTaskId: ctx.taskId ?? null,
        suggestedTaskName: ctx.taskName ?? null,
        sprintMinutes: rule.action.sprintMinutes ?? 5,
      });
      created.push(item);
    }

    return created;
  }
}
