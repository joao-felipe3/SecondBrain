import { Injectable, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../../config/env';
import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import { GameLedgerService } from '../../gamification/services/game-ledger.service';
import { isMuted } from '../../settings/muted-suggestions';
import { SettingsService } from '../../settings/settings.service';
import { AbsenceCalendar } from '../../shared/absence/absence-calendar.service';
import { DomainEventBus, DomainEvents, InterventionOpenedEvent } from '../../shared/events';
import { DEFAULT_USER_ID } from '../../shared/user/default-user';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { ContextSignal } from '../schemas/context-signal.schema';
import type { DopamineCategoryId } from '../rules/dopamine-sources.util';
import {
  blockingTriggers,
  CHOICE_STATUS,
  byPriority,
  type GuardianChoice,
  type InterventionActionType,
  type InterventionOrigin,
  type InterventionTriggerType,
} from '../rules/intervention-types';
import { IfThenRule } from '../schemas/if-then-rule.schema';
import { InterventionLog, type InterventionStatus } from '../schemas/intervention-log.schema';

/** Um aviso sem resposta há mais tempo do que isto dá lugar ao próximo do mesmo tipo. */
const FORGOTTEN_MS = 60 * 60_000;
/** Um adiamento que venceu com o servidor desligado só volta a aparecer no app. */
const LATE_SNOOZE_MS = 10 * 60_000;

export interface CreateInterventionInput {
  userId: string;
  ruleId?: string | null;
  /** Padrão: `app`. */
  origin?: InterventionOrigin;
  triggerType: InterventionTriggerType;
  actionType: InterventionActionType;
  title: string;
  message: string;
  suggestedTaskId?: string | null;
  suggestedTaskName?: string | null;
  sprintMinutes?: number;
  /** Quem mostra é o Guardião, na hora: fica só o registro, sem virar aviso no app. */
  shownByGuardian?: boolean;
  /** A hora que a pessoa escolheu para isto: a da regra, ou a do limite do foco. */
  chosenAt?: Date;
}

@Injectable()
export class InterventionEngineService implements OnModuleInit, OnModuleDestroy {
  private timeRuleTimer: ReturnType<typeof setInterval> | null = null;

  constructor(
    @InjectModel(InterventionLog.name)
    private readonly logModel: Model<InterventionLog>,
    @InjectModel(ContextSignal.name)
    private readonly signalModel: Model<ContextSignal>,
    @InjectModel(IfThenRule.name)
    private readonly ruleModel: Model<IfThenRule>,
    private readonly tasks: TaskRepository,
    @Optional() private readonly settingsService?: SettingsService,
    @Optional() private readonly ledger?: GameLedgerService,
    @Optional() private readonly absences?: AbsenceCalendar,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  onModuleInit(): void {
    if (!runsBackgroundWork()) return;
    this.timeRuleTimer = setInterval(() => {
      void this.evaluateAllTimeOfDayRules().catch(() => undefined);
      void this.reopenSnoozed().catch(() => undefined);
    }, 60_000);
    this.timeRuleTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timeRuleTimer) clearInterval(this.timeRuleTimer);
    this.timeRuleTimer = null;
  }

  async evaluateAllTimeOfDayRules(now = new Date()): Promise<void> {
    const userIds = await this.ruleModel
      .distinct('userId', { enabled: true, 'trigger.type': 'time-of-day' })
      .exec();
    for (const userId of userIds) {
      if (typeof userId === 'string' && userId) {
        await this.evaluateTimeOfDay(userId, now).catch(() => undefined);
      }
    }
  }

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

  private async pickSuggestedTaskForAction(
    userId: string,
    actionType: InterventionActionType,
  ): Promise<TaskRecord | null> {
    if (actionType === 'suggest-5min-sprint' || actionType === 'suggest-decompose') {
      return this.pickHardOpenTask(userId);
    }
    const open = (await this.tasks.find({ concluded: false, shelved: false }, { limit: 50 })).filter(
      (t) => (t.userId ?? DEFAULT_USER_ID) === userId,
    );
    if (!open.length) return null;

    if (actionType === 'suggest-upkeep') {
      return open.find((t) => t.kind === 'upkeep') ?? open[0] ?? null;
    }

    if (actionType === 'suggest-small-wins') {
      const quick = [...open].sort((a, b) => (a.difficult ?? 1) - (b.difficult ?? 1));
      return quick[0] ?? null;
    }

    return null;
  }

  /** Verifica se há combate/foco ativo para perguntar gentilmente antes de interromper. */
  async hasActiveFocus(userId: string): Promise<boolean> {
    const doing = await this.tasks.find(
      { status: 'doing', concluded: false, shelved: false },
      { limit: 10 },
    );
    return doing.some((t) => (t.userId ?? DEFAULT_USER_ID) === userId);
  }

  /**
   * Cria intervenção leve e não punitiva. Nunca aplica dano nem dispara combo-breaker: quando o Guardião quebra um
   * foco (Fase 13), quem interrompe e cobra a Sanidade é o `CombatService` (ADR-023).
   */
  async createIntervention(input: CreateInterventionInput) {
    const recentSame = input.shownByGuardian ? null : await this.recentSame(input);
    if (recentSame) return recentSame;

    let taskId = input.suggestedTaskId ?? null;
    let taskName = input.suggestedTaskName ?? null;
    if (
      !taskId &&
      (input.actionType === 'suggest-5min-sprint' ||
        input.actionType === 'suggest-decompose' ||
        input.actionType === 'suggest-upkeep' ||
        input.actionType === 'suggest-small-wins')
    ) {
      const picked = await this.pickSuggestedTaskForAction(input.userId, input.actionType);
      taskId = picked?._id ?? null;
      taskName = picked?.name ?? null;
    }

    const activeCombatWarning = await this.hasActiveFocus(input.userId);
    const created = await this.logModel.create({
      userId: input.userId,
      origin: input.origin ?? 'app',
      ruleId: input.ruleId ?? null,
      triggerType: input.triggerType,
      actionType: input.actionType,
      title: input.title.slice(0, 100),
      message: input.message.slice(0, 240),
      suggestedTaskId: taskId,
      suggestedTaskName: taskName,
      sprintMinutes: Math.max(1, Math.min(30, Number(input.sprintMinutes ?? 5))),
      status: input.shownByGuardian ? 'dismissed' : 'pending',
      snoozedUntil: null,
      activeCombatWarning,
      occurredAt: new Date(),
    });
    const log = created.toObject();
    this.announce(log, input.chosenAt ?? null);
    return log;
  }

  /** O aviso aberto que já diz isto. Um esquecido é fechado aqui: ele calaria todos os próximos do mesmo tipo. */
  private async recentSame({ userId, triggerType, ruleId = null }: CreateInterventionInput) {
    const since = new Date(Date.now() - FORGOTTEN_MS);
    // cada regra com hora marcada é um aviso: a das 14:00 sem resposta não cala a das 14:30
    const rule = triggerType === 'time-of-day' ? { ruleId } : {};
    // o "5 minutos e volto" do Guardião não tem hora para voltar aqui: quem reabre é o cliente
    const openIn = (time: { $lt: Date } | { $gte: Date }) => [
      { status: 'pending' as const, updatedAt: time },
      { status: 'snoozed' as const, snoozedUntil: time },
    ];
    await this.logModel
      .updateMany(
        { userId, triggerType, ...rule, $or: openIn({ $lt: since }) },
        { $set: { status: 'dismissed', snoozedUntil: null } },
      )
      .exec();
    return this.logModel
      .findOne({
        userId,
        triggerType: { $in: blockingTriggers(triggerType) },
        ...rule,
        $or: openIn({ $gte: since }),
      })
      .lean()
      .exec();
  }

  private announce(
    log: { _id: unknown; userId: string; triggerType: InterventionTriggerType },
    chosenAt: Date | null,
  ): void {
    this.events?.publish(
      DomainEvents.InterventionOpened,
      new InterventionOpenedEvent(log.userId, String(log._id), log.triggerType, chosenAt),
    );
  }

  /** O adiamento venceu: o aviso se abre de novo. */
  async reopen({ _id, snoozedUntil }: { _id: unknown; snoozedUntil: Date | null }): Promise<void> {
    const back = await this.logModel
      .findOneAndUpdate(
        { _id: String(_id), status: 'snoozed', snoozedUntil },
        { $set: { status: 'pending', snoozedUntil: null } },
        { returnDocument: 'after' },
      )
      .lean()
      .exec();
    if (back) this.announce(back, snoozedUntil);
  }

  /** Os dos vitais ficam de fora: a pausa do foco volta com o relógio dele, e o resto só aparece no app. */
  async reopenSnoozed(now = new Date()): Promise<void> {
    const over = await this.logModel
      .find({
        status: 'snoozed',
        snoozedUntil: { $lte: now, $gt: new Date(now.getTime() - LATE_SNOOZE_MS) },
        origin: { $ne: 'vitals' },
      })
      .select({ snoozedUntil: 1 })
      .lean()
      .exec();
    for (const log of over) await this.reopen(log);
  }

  async findOne(userId: string, interventionId: string) {
    return this.logModel
      .findOne({ _id: String(interventionId), userId: String(userId) })
      .lean()
      .exec();
  }

  /** O que a pessoa escolheu na tela da intenção. Já nasce respondido, então não aparece como aviso no app. */
  async recordGuardianChoice(input: {
    userId: string;
    clientEventId: string;
    ruleId: string | null;
    title: string;
    message: string;
    actionType: InterventionActionType;
    choice: GuardianChoice;
    occurredAt: Date;
    contractId?: string | null;
    dopamineCategory?: DopamineCategoryId | null;
  }) {
    const { userId, clientEventId, choice, ...log } = input;
    return this.logOnce(userId, clientEventId, {
      ...log,
      triggerType: 'dopamine-source',
      status: CHOICE_STATUS[choice],
    });
  }

  /** Emergência que libera a escalada no dia até amanhã: só para o histórico, nunca um aviso no app. */
  async recordEscalationRelease(input: {
    userId: string;
    clientEventId: string;
    message: string;
    occurredAt: Date;
  }) {
    const { userId, clientEventId, message, occurredAt } = input;
    return this.logOnce(userId, clientEventId, {
      title: 'Escalada no dia: emergência',
      message: message.slice(0, 240),
      triggerType: 'dopamine-source',
      actionType: 'hard-block',
      status: 'dismissed',
      occurredAt,
    });
  }

  /** Saída, emergência ou quebra de contrato: só para o histórico, nunca um aviso no app. */
  async recordContractEvent(input: {
    userId: string;
    clientEventId: string;
    contractId: string;
    title: string;
    message: string;
    occurredAt: Date;
  }) {
    const { userId, clientEventId, ...log } = input;
    return this.logOnce(userId, clientEventId, {
      ...log,
      triggerType: 'focus-contract',
      actionType: 'contract-event',
      status: 'accepted',
    });
  }

  private logOnce(userId: string, clientEventId: string, log: Partial<InterventionLog>) {
    return this.logModel
      .findOneAndUpdate(
        { userId: String(userId), clientEventId: String(clientEventId) },
        { $setOnInsert: { ...log, origin: 'os-guardian' } },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true },
      )
      .lean()
      .exec();
  }

  /** Detecta sequência contínua de distrações (>= limiar configurado) e sugere retomada gentil. */
  async detectDistractionStreak(userId: string) {
    const settings = this.settingsService
      ? await this.settingsService.getSettings(userId).catch(() => null)
      : null;
    const configuredThreshold = Math.max(1, Number(settings?.distractionStreakThreshold ?? 2) || 2);

    // Verifica se há regra Se-Então customizada para distraction-streak
    const customRule = await this.ruleModel
      .findOne({ userId, enabled: true, 'trigger.type': 'distraction-streak' })
      .lean()
      .exec();

    const requiredStreak = customRule
      ? Math.max(1, Number(customRule.trigger.minStreak ?? configuredThreshold) || 2)
      : configuredThreshold;

    const recent = await this.signalModel
      .find({ userId, continuation: { $ne: true } })
      .sort({ occurredAt: -1 })
      .limit(Math.max(5, requiredStreak + 2))
      .select({ classification: 1, occurredAt: 1 })
      .lean()
      .exec();

    if (recent.length < requiredStreak) return null;
    let streak = 0;
    for (const s of recent) {
      if (s.classification === 'distracted') streak += 1;
      else break;
    }
    if (streak < requiredStreak) return null;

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

    if (customRule) {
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

    // a regra que a pessoa escreveu tem a sua própria chave; aqui é só a sugestão automática
    if (isMuted(settings, 'distraction-streak')) return null;
    return this.createIntervention({
      userId,
      triggerType: 'distraction-streak',
      actionType: 'suggest-5min-sprint',
      title: 'Pausa para respirar e retomar?',
      message: `Notamos ${streak} momentos seguidos fora de foco. Que tal destravar 5 minutos sem pressão?`,
      sprintMinutes: 5,
    });
  }

  /** Avalia regras Se-Então do tipo horário do dia dentro da janela de 60 minutos do horário configurado. */
  async evaluateTimeOfDay(userId: string, now = new Date()): Promise<void> {
    const rules = await this.ruleModel
      .find({ userId, enabled: true, 'trigger.type': 'time-of-day' })
      .exec();
    if (!rules.length) return;

    const ledgerState = this.ledger ? await this.ledger.getState(userId).catch(() => null) : null;
    const tz = normalizeTzOffset(ledgerState?.tzOffsetMinutes ?? now.getTimezoneOffset());
    const shifted = new Date(now.getTime() - tz * 60_000);
    const currentMinutes = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
    const todayKey = localDayKey(now, tz);
    if ((await this.absences?.away(userId))?.has(todayKey)) return;

    for (const rule of rules) {
      const hhmm = rule.trigger?.hhmm?.trim();
      if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) continue;
      const [hStr, mStr] = hhmm.split(':');
      const targetMinutes = Number(hStr) * 60 + Number(mStr);
      const diff = currentMinutes - targetMinutes;
      if (diff < 0) continue;

      if (rule.lastTriggeredAt) {
        const lastDate = new Date(rule.lastTriggeredAt);
        if (localDayKey(lastDate, tz) === todayKey) continue;
        if (now.getTime() - lastDate.getTime() < rule.cooldownMinutes * 60_000) continue;
      }

      rule.lastTriggeredAt = now;
      await rule.save();
      await this.createIntervention({
        userId,
        ruleId: String(rule._id),
        triggerType: 'time-of-day',
        actionType: rule.action.type,
        title: rule.name,
        message: rule.action.message,
        sprintMinutes: rule.action.sprintMinutes ?? 5,
        chosenAt: new Date(now.getTime() - diff * 60_000),
      });
    }
  }

  async listPending(userId: string) {
    await this.evaluateTimeOfDay(userId).catch(() => undefined);
    const now = new Date();
    const open = await this.logModel
      .find({
        userId,
        $or: [{ status: 'pending' }, { status: 'snoozed', snoozedUntil: { $lte: now } }],
      })
      .sort({ occurredAt: -1 })
      .limit(50)
      .lean()
      .exec();
    // a tela mostra o primeiro: com vários abertos, vale a prioridade e não só o mais novo
    return byPriority(open).slice(0, 10);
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
