import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  CharacterEnergyReportedEvent,
  DomainEvents,
  OnDomainEvent,
  PomodoroSessionLoggedEvent,
  TaskPostponedEvent,
} from '../../shared/events';
import { DOPAMINE_CATEGORY_LABELS, type DopamineCategoryId } from '../rules/dopamine-sources.util';
import { actionFitsTrigger, isDopamineTrigger, isShownByGuardian } from '../rules/intervention-types';
import type { GuardianChoiceDto } from '../dto/guardian.dto';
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
  category?: DopamineCategoryId;
  /** % da cota do dia antes e depois do sinal: a regra só vale na passagem. */
  quotaPercentBefore?: number;
  quotaPercent?: number;
}

export const DEFAULT_QUOTA_PERCENT = 80;

/** O limite de "energia baixa" vai de 1 a 5; planos antigos guardaram 40, que valeria para qualquer resposta. */
const DEFAULT_MAX_RATING = 2;
const maxRatingOf = (saved: number | undefined) => (saved && saved <= 5 ? saved : DEFAULT_MAX_RATING);

function assertFits(trigger: IfThenTrigger, action: IfThenAction): void {
  if (!actionFitsTrigger(trigger.type, action.type)) {
    throw new BadRequestException(
      'Mostrar a intenção e bloqueio suave só valem para fontes de dopamina e cotas.',
    );
  }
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

  /** As regras que o cliente do Guardião executa. */
  async listForGuardian(userId: string) {
    return this.ruleModel
      .find({
        userId: String(userId),
        enabled: true,
        'trigger.type': { $in: ['dopamine-source', 'dopamine-quota'] },
      })
      .select({ name: 1, trigger: 1, action: 1, cooldownMinutes: 1 })
      .sort({ createdAt: -1 })
      .lean()
      .exec();
  }

  /** Registra a escolha da tela da intenção e conta o intervalo da regra a partir dela. */
  async recordGuardianChoice(userId: string, dto: GuardianChoiceDto) {
    const now = new Date();
    const chosen = new Date(dto.occurredAt);
    const occurredAt = chosen > now ? now : chosen;
    if (!dto.ruleId) {
      const source = dto.category ? DOPAMINE_CATEGORY_LABELS[dto.category] : 'Pausa Limpa';
      const title =
        dto.phase === 'break'
          ? 'Bloqueio suave na pausa'
          : dto.phase === 'escalation-warn'
            ? 'Escalada no dia: aviso'
            : dto.phase === 'escalation-soft'
              ? 'Escalada no dia: bloqueio suave'
              : dto.phase === 'escalation-hard'
                ? 'Escalada no dia: bloqueio duro'
                : dto.phase === 'protected'
                  ? 'Bloqueio suave em horário reservado'
                  : 'Bloqueio suave no foco';
      const actionType =
        dto.phase === 'escalation-hard'
          ? 'hard-block'
          : dto.phase === 'escalation-warn'
            ? 'show-intention'
            : 'soft-block';
      return this.interventions.recordGuardianChoice({
        userId,
        clientEventId: dto.clientEventId,
        ruleId: null,
        title,
        message: `Fonte: ${source}`,
        actionType,
        choice: dto.choice,
        occurredAt,
        dopamineCategory: dto.category ?? null,
      });
    }
    const rule = await this.ruleModel
      .findOne({ _id: String(dto.ruleId), userId: String(userId) })
      .exec();
    if (!rule) throw new NotFoundException('Regra não encontrada.');
    const saved = await this.interventions.recordGuardianChoice({
      userId,
      clientEventId: dto.clientEventId,
      ruleId: String(rule._id),
      title: rule.name,
      message: rule.action.message,
      actionType: rule.action.type,
      choice: dto.choice,
      occurredAt,
      dopamineCategory: dto.category ?? rule.trigger.category ?? null,
    });
    if (!rule.lastTriggeredAt || rule.lastTriggeredAt < occurredAt) {
      rule.lastTriggeredAt = occurredAt;
      await rule.save();
    }
    return saved;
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
    assertFits(dto.trigger, dto.action);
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
    if (patch.trigger || patch.action) {
      assertFits(patch.trigger ?? rule.trigger, patch.action ?? rule.action);
    }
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

  /** A ficha fala em 0 a 100 e as regras em 1 a 5, a mesma conta do check-in rápido ao contrário. */
  @OnDomainEvent(DomainEvents.CharacterEnergyReported)
  async onEnergyReported(event: CharacterEnergyReportedEvent) {
    await this.evaluateTrigger(event.userId, 'low-checkin', {
      rating: Math.round(event.level / 25) + 1,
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

  /**
   * A passagem do limite da cota: as regras da pessoa ou, sem nenhuma para a categoria, um aviso padrão nos 80%.
   * Só informa, nunca bloqueia.
   */
  async evaluateQuota(
    userId: string,
    ctx: {
      category: DopamineCategoryId;
      usedBefore: number;
      used: number;
      quota: number;
      /** A pessoa desligou o aviso padrão; as regras dela continuam valendo. */
      isDefaultMuted?: boolean;
    },
  ) {
    const { category, usedBefore, used, quota } = ctx;
    const quotaPercentBefore = (usedBefore / quota) * 100;
    const quotaPercent = (used / quota) * 100;
    const hasRule = await this.ruleModel.exists({
      userId: String(userId),
      enabled: true,
      'trigger.type': 'dopamine-quota',
      'trigger.category': { $in: [category, null] },
    });
    if (hasRule) {
      return this.evaluateTrigger(userId, 'dopamine-quota', {
        category,
        quotaPercentBefore,
        quotaPercent,
      });
    }
    if (ctx.isDefaultMuted) return [];
    if (quotaPercentBefore >= DEFAULT_QUOTA_PERCENT || quotaPercent < DEFAULT_QUOTA_PERCENT) return [];
    return [
      await this.interventions.createIntervention({
        userId,
        origin: 'os-guardian',
        triggerType: 'dopamine-quota',
        actionType: 'gentle-nudge',
        title: `${DOPAMINE_CATEGORY_LABELS[category]}: perto da cota de hoje`,
        message: 'É só para você saber: a escolha é sua.',
        shownByGuardian: true,
      }),
    ];
  }

  async evaluateTrigger(userId: string, triggerType: IfThenTriggerType, ctx: IfThenTriggerContext = {}) {
    const rules = await this.ruleModel
      .find({ userId, enabled: true, 'trigger.type': triggerType })
      .exec();
    const nowMs = Date.now();
    const created: Array<{ title: string; message: string }> = [];

    for (const rule of rules) {
      if (isShownByGuardian(triggerType, rule.action.type)) continue;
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
        if (typeof ctx.rating === 'number' && ctx.rating > maxRatingOf(rule.trigger.maxRating)) continue;
      }
      if (isDopamineTrigger(triggerType) && rule.trigger.category) {
        if (rule.trigger.category !== ctx.category) continue;
      }
      if (triggerType === 'dopamine-quota') {
        const limit = rule.trigger.quotaPercent ?? DEFAULT_QUOTA_PERCENT;
        if ((ctx.quotaPercentBefore ?? 0) >= limit || (ctx.quotaPercent ?? 0) < limit) continue;
      }
      if (triggerType === 'time-of-day' && rule.trigger.hhmm && ctx.hhmm) {
        if (rule.trigger.hhmm !== ctx.hhmm) continue;
      }

      rule.lastTriggeredAt = new Date(nowMs);
      await rule.save();

      const item = await this.interventions.createIntervention({
        userId,
        origin: isDopamineTrigger(triggerType) ? 'os-guardian' : 'app',
        ruleId: String(rule._id),
        triggerType,
        actionType: rule.action.type,
        title: rule.name,
        message: rule.action.message,
        suggestedTaskId: ctx.taskId ?? null,
        suggestedTaskName: ctx.taskName ?? null,
        sprintMinutes: rule.action.sprintMinutes ?? 5,
        shownByGuardian: triggerType === 'dopamine-quota',
      });
      created.push(item);
    }

    return created;
  }
}
