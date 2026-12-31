import { Inject, Injectable, Optional } from '@nestjs/common';
import { resolveCharacterClass } from '../rules/character-classes';
import {
  DomainEventBus,
  DomainEvents,
  OnDomainEvent,
  StudyRewardedEvent,
  idText,
  type AnchorCompletedEvent,
  type AnchorSkippedEvent,
  type AnchorUndoneEvent,
  type HealthMealCompletedEvent,
  type HealthPlanActionEvent,
  type HealthPlanActionKind,
  type LoggedSession,
  type PomodoroSessionLoggedEvent,
  type PomodoroSessionTrackedEvent,
  type PomodoroSessionUntrackedEvent,
  type SettingsUpdatedEvent,
  type StudySessionLoggedEvent,
  type TaskCompletedEvent,
  type TaskRecurringSkippedEvent,
} from '../../shared/events';
import { DURABILITY_TUNING, foodDayValue } from '../rules/durability-rules.util';
import { SANITY_TUNING } from '../rules/sanity-rules.util';
import { AnchorService } from '../../routine/anchor.service';
import { comboActive } from '../../routine/anchor.util';
import { ConsistencyService } from '../services/consistency.service';
import { DurabilityService } from '../services/durability.service';
import { HpService } from '../services/hp.service';
import { SanityPressureService } from '../services/sanity-pressure.service';
import { EffortService } from '../services/effort.service';
import { EnergyReaderService } from '../services/energy-reader.service';
import { GameLedgerService } from '../services/game-ledger.service';
import { CharacterService, DEFAULT_GAME_USER_ID } from '../services/character.service';
import { gameStatus } from '../rules/character-snapshot.util';
import { activeModifiers } from '../rules/active-modifiers';
import { applyModifiers } from '../rules/reward-modifiers';
import { localDayKey } from '../rules/game-days.util';
import { deservesLootDrop, rollDrop } from '../rules/loot-drop.util';
import {
  isTrivialTask,
  rewardForFocus,
  rewardForTask,
  REWARD_TUNING,
  xpForTracked,
  type TaskRewardInput,
} from '../rules/reward-rules.util';

const idOf = idText;

/**
 * Chave do XP de uma sessão: usuário + tipo + início. A fila de reenvio do pomodoro pode mandar a MESMA sessão duas
 * vezes, e o servidor grava cada envio com um id novo; o início identifica a sessão de verdade. É o formato do livro
 * antigo do herói (`tipo:início`), então a importação dele cai na mesma chave.
 */
export function focusSessionKey(userId: string, kind: string, startedAt: Date | string): string {
  const start = new Date(startedAt);
  const iso = Number.isNaN(start.getTime()) ? String(startedAt) : start.toISOString();
  return `pomodoro.session_logged:${userId}:${kind}:${iso}`;
}

/** O que a regra lê de uma tarefa (o documento do Mongo ou um objeto simples). */
export function taskRewardFacts(task: Record<string, unknown> | null | undefined): TaskRewardInput {
  const n = (value: unknown) => (value === null || value === undefined ? null : Number(value));
  return {
    difficulty: n(task?.difficult),
    priority: n(task?.priority),
    pomodorosPlanned: n(task?.pomodorosPlanned),
    pomodorosDid: n(task?.pomodorosDid),
    isKeyTask: Boolean(task?.milestoneId || task?.waveId),
    taskKind: task?.kind === 'upkeep' ? 'upkeep' : 'quest',
  };
}

/**
 * Escuta os eventos do domínio e lança ganhos no razão. `tasks` e `pomodoro` nunca chamam a gamificação (Fase 7,
 * item 2). Pausado ou desligado: nada é lançado. Um erro aqui nunca derruba quem emitiu o evento: o
 * `@OnDomainEvent` o guarda em `event_failures`, e o reprocessamento é seguro porque todo lançamento tem chave de
 * idempotência.
 */
@Injectable()
export class GameEventsListener {
  constructor(
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
    private readonly hp: HpService,
    private readonly consistency: ConsistencyService,
    // só as respostas às âncoras; a gamificação não conhece o resto da rotina
    @Inject(AnchorService) private readonly anchors: Pick<AnchorService, 'comboFrom' | 'mealsOn'>,
    private readonly durability: DurabilityService,
    private readonly pressure: SanityPressureService,
    private readonly effort: EffortService,
    private readonly events: DomainEventBus,
    @Optional() private readonly energy?: EnergyReaderService,
  ) {}

  /** Hábito pulado (`task.recurring_skipped`): fica no razão e protege o streak daquele dia, sem XP. */
  @OnDomainEvent(DomainEvents.TaskRecurringSkipped, { retry: true })
  async onRecurringSkipped(event: TaskRecurringSkippedEvent): Promise<void> {
    const task = event?.task as unknown as Record<string, unknown> | undefined;
    const taskId = idOf(task?._id);
    if (!taskId) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    const tz = await this.character.tzOf(userId);
    const at = new Date(event.skippedAt ?? Date.now());
    await this.ledger.record({
      userId,
      kind: 'habit-skipped',
      deltas: {},
      idempotencyKey: `task.recurring_skipped:${taskId}`,
      dayKey: localDayKey(at, tz),
      occurredAt: at,
      source: { event: DomainEvents.TaskRecurringSkipped, refId: taskId },
      explanation: ['Ocorrência de hábito pulada: a sequência continua'],
    });
  }

  /**
   * Voltar da pausa, religar o jogo ou mexer nas penalidades nunca cobra o passado: os dias até ontem passam como
   * acertados, sem perda.
   */
  @OnDomainEvent(DomainEvents.SettingsUpdated)
  async onSettingsUpdated(event: SettingsUpdatedEvent): Promise<void> {
    if (!event?.userId || !event.changed || !Object.keys(event.changed).length) return;
    await this.hp.forgiveUntilYesterday(event.userId);
    await this.consistency.forgiveStreakUntilYesterday(event.userId);
    if (event.changed.durabilityEnabled === true) {
      await this.durability.forgive(event.userId);
    }
  }

  @OnDomainEvent(DomainEvents.TaskCompleted, { retry: true })
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const task = event?.task as unknown as Record<string, unknown> | undefined;
    const taskId = idOf(task?._id);
    if (!taskId) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    const completedAt = new Date(event.completedAt ?? Date.now());
    if (task?.kind === 'upkeep') {
      await this.durability.recordUpkeep(userId, task.pillar, completedAt);
      await this.markUpkeep(userId, taskId, completedAt);
    }
    // `new Date`: no reprocessamento o evento volta do Mongo, e a data pode vir como texto
    await this.grantTask(userId, task!, completedAt);
    await this.effort.onTaskCompleted(userId, task!, completedAt);
  }

  @OnDomainEvent(DomainEvents.AnchorCompleted, { retry: true })
  async onAnchorCompleted(event: AnchorCompletedEvent): Promise<void> {
    await this.syncFood(event);
  }

  @OnDomainEvent(DomainEvents.AnchorSkipped, { retry: true })
  async onAnchorSkipped(event: AnchorSkippedEvent): Promise<void> {
    await this.syncFood(event);
  }

  @OnDomainEvent(DomainEvents.AnchorUndone, { retry: true })
  async onAnchorUndone(event: AnchorUndoneEvent): Promise<void> {
    await this.syncFood(event);
  }

  /**
   * O sinal diário de Alimentação (Q21) acompanha as refeições respondidas do dia. Lê a situação de agora, e não a do
   * evento: repetido ou fora de ordem, o resultado é o mesmo.
   */
  private async syncFood(event: { userId?: string; kind?: string; day: string }): Promise<void> {
    if (!event?.userId || event.kind !== 'meal') return;
    const value = foodDayValue(await this.anchors.mealsOn(event.userId, event.day));
    if (value === null) await this.durability.dropManualSignal(event.userId, 'food', event.day);
    else await this.durability.recordSignal(event.userId, 'food', value, 'manual', event.day);
  }

  @OnDomainEvent(DomainEvents.PomodoroSessionLogged, { retry: true })
  async onSessionLogged(event: PomodoroSessionLoggedEvent): Promise<void> {
    const session = event?.session;
    if (!session?.id) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    await this.grantFocus(userId, session);
    // depois do ganho, e não ao mesmo tempo: os dois mexem na Sanidade
    await this.pressure.onFocusLogged(userId, session);
    await this.effort.onFocusLogged(userId, session);
  }

  /**
   * Trabalho sem cronômetro confirmado pela pessoa: só XP, sem moedas, Sanidade nem bônus de foco (ADR-024). Sem
   * `retry`: horas depois a pessoa já pode ter desfeito o registro, e o XP voltaria.
   */
  @OnDomainEvent(DomainEvents.PomodoroSessionTracked)
  async onSessionTracked(event: PomodoroSessionTrackedEvent): Promise<void> {
    const { tracked } = event;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return;
    // a sugestão que veio de um estudo já premiado só registra o tempo na tarefa
    if (await this.ledger.hasStudyEndingAt(userId, new Date(tracked.endedAt))) return;
    const xp = xpForTracked(tracked.seconds, CharacterService.weightsOf(settings));
    if (!xp) return;
    const occurredAt = new Date(tracked.endedAt);
    await this.ledger.record({
      userId,
      kind: 'bonus',
      deltas: { xp },
      idempotencyKey: `${DomainEvents.PomodoroSessionTracked}:${tracked.id}`,
      dayKey: localDayKey(occurredAt, await this.character.tzOf(userId)),
      occurredAt,
      source: { event: DomainEvents.PomodoroSessionTracked, refId: tracked.id },
      explanation: ['Trabalho sem cronômetro (vale metade do XP)'],
      meta: { taskId: tracked.taskId, minutes: Math.round(tracked.seconds / 60) },
    });
  }

  /** O registro foi desfeito: o XP dele volta, como um lançamento novo (o razão não apaga nada). */
  @OnDomainEvent(DomainEvents.PomodoroSessionUntracked, { retry: true })
  async onSessionUntracked(event: PomodoroSessionUntrackedEvent): Promise<void> {
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    await this.ledger.revert(
      userId,
      `${DomainEvents.PomodoroSessionTracked}:${event.trackedId}`,
      'Trabalho sem cronômetro desfeito',
    );
  }

  /** Estudo cronometrado na Academia rende como um foco (XP, moedas, Sanidade) e anda a Aventura. */
  @OnDomainEvent(DomainEvents.StudySessionLogged, { retry: true })
  async onStudySession(event: StudySessionLoggedEvent): Promise<void> {
    const study = event?.session;
    if (!study?.sessionId) return;
    const seconds = study.timedSeconds ?? 0;
    if (seconds < REWARD_TUNING.focusMinMinutes * 60) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    const endedAt = new Date(study.endedAt);
    const startedAt = new Date(endedAt.getTime() - seconds * 1000);
    if (await this.ledger.hasFocusBetween(userId, startedAt, endedAt)) return;
    const granted = await this.grantFocus(
      userId,
      {
        id: study.sessionId,
        taskId: null,
        kind: 'focus',
        plannedSeconds: seconds,
        actualSeconds: seconds,
        completed: true,
        startedAt: new Date(study.startedAt),
        endedAt,
      },
      {
        key: `${DomainEvents.StudySessionLogged}:${study.sessionId}`,
        event: DomainEvents.StudySessionLogged,
        sessionKind: 'study',
        explanation: 'Estudo na Academia',
      },
    );
    if (granted) {
      this.events.publish(DomainEvents.StudyRewarded, new StudyRewardedEvent(userId, study.sessionId));
    }
  }

  /**
   * Refeição planejada e feita alimenta o pilar Alimentação da Durabilidade pela regularidade,
   * nunca por quantidade de calorias (Fase 19, item 31). Sair do plano nunca tira HP nem quebra sequência.
   */
  @OnDomainEvent(DomainEvents.HealthMealCompleted, { retry: true })
  async onHealthMealCompleted(event: HealthMealCompletedEvent): Promise<void> {
    const meal = event?.meal;
    if (!meal?.fromPlannedSlot || !meal.date) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    await this.durability.recordSignal(
      userId,
      'food',
      DURABILITY_TUNING.upkeepSignal,
      'upkeep',
      meal.date,
    );
  }

  /**
   * Gamificação ética de saúde (Fase 19, itens 29, 32 e 33):
   * XP apenas por planejar, preparar, treinar conforme o plano ou cumprir descanso planejado.
   * Nunca premia comer menos, treinar além ou perder peso; nunca tira HP nem quebra sequência.
   * Treinos também descontam o custo estimado da Energia do dia.
   */
  @OnDomainEvent(DomainEvents.HealthPlanAction, { retry: true })
  async onHealthPlanAction(event: HealthPlanActionEvent): Promise<void> {
    const action = event?.planAction;
    if (!action?.refId || !action.action) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return;

    const xpTable: Record<HealthPlanActionKind, number> = {
      meal_plan: 15,
      batch_prep: 20,
      weekly_review: 15,
      planned_workout: 20,
      planned_rest_day: 15,
    };
    const xp = xpTable[action.action] ?? 0;
    if (!xp) return;

    const occurredAt = new Date();
    const tz = await this.character.tzOf(userId);
    const today = localDayKey(occurredAt, tz);
    const dayKey = /^\d{4}-\d{2}-\d{2}$/.test(action.date) ? action.date : today;

    const recorded = await this.ledger.record({
      userId,
      kind: 'bonus',
      deltas: { xp },
      idempotencyKey: `${DomainEvents.HealthPlanAction}:${action.action}:${action.refId}`,
      dayKey,
      occurredAt,
      source: { event: DomainEvents.HealthPlanAction, refId: action.refId },
      explanation: [action.label || 'Ação de cuidado conforme o plano'],
      meta: { healthAction: action.action },
    });

    if (
      recorded &&
      action.action === 'planned_workout' &&
      typeof action.energyCost === 'number' &&
      action.energyCost > 0 &&
      dayKey === today &&
      this.energy
    ) {
      const clampedCost = Math.min(25, Math.max(1, Math.round(action.energyCost)));
      await this.energy.spend(userId, clampedCost, 'effort', occurredAt).catch(() => undefined);
    }
  }

  private async grantFocus(
    userId: string,
    session: LoggedSession,
    origin?: { key: string; event: string; sessionKind: string; explanation: string },
  ): Promise<boolean> {
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return false;
    const reward = rewardForFocus(session, CharacterService.weightsOf(settings));
    if (!reward.xp && !reward.coins) return false;

    const tz = await this.character.tzOf(userId);
    const occurredAt = new Date(session.endedAt ?? Date.now());
    const dayKey = localDayKey(occurredAt, tz);
    const key = origin?.key ?? focusSessionKey(userId, session.kind, session.startedAt);
    const { reward: final, applied } = applyModifiers(
      reward,
      { source: 'focus-session', dayKey, seed: key, facts: { ...session } },
      activeModifiers(settings, await this.character.modifierState(userId, occurredAt)),
    );
    const recorded = await this.ledger.record({
      userId,
      kind: 'focus-session',
      deltas: final,
      idempotencyKey: key,
      dayKey,
      occurredAt,
      source: { event: origin?.event ?? DomainEvents.PomodoroSessionLogged, refId: session.id },
      explanation: origin ? [origin.explanation] : final.explanation,
      modifiers: applied,
      meta: {
        taskId: session.taskId,
        sessionKind: origin?.sessionKind ?? session.kind,
        completed: session.completed,
        minutes: Math.round(session.actualSeconds / 60),
      },
    });
    if (
      // no reprocessamento o ganho já existe, e a Sanidade não volta duas vezes
      recorded &&
      session.completed &&
      (session.kind === 'focus' || session.kind === 'maker' || session.kind === 'sprint')
    ) {
      await this.character
        .restoreSanity(userId, SANITY_TUNING.recoveryOnFocus, { source: 'app', cause: 'focus' })
        .catch(() => undefined);
    }
    return Boolean(recorded);
  }

  /** Manutenção feita não rende nada (Fase 9, item 5), mas o dia foi de ação: não quebra a sequência nem custa vida. */
  private async markUpkeep(userId: string, taskId: string, completedAt: Date): Promise<void> {
    if (gameStatus(await this.character.settingsOf(userId)) !== 'active') return;
    await this.ledger.record({
      userId,
      kind: 'upkeep-completed',
      deltas: {},
      idempotencyKey: `upkeep.completed:${taskId}`,
      dayKey: localDayKey(completedAt, await this.character.tzOf(userId)),
      occurredAt: completedAt,
      source: { event: DomainEvents.TaskCompleted, refId: taskId },
      explanation: ['Manutenção concluída: conta como dia com ação'],
    });
  }

  /** Lança o ganho de uma tarefa concluída (usado pelo evento e pela migração retroativa). */
  async grantTask(
    userId: string,
    task: Record<string, unknown>,
    completedAt: Date,
    options: { backfill?: boolean } = {},
  ): Promise<boolean> {
    // Upkeep (manutenção) não rende XP nem moedas (Fase 9, item 5): a recompensa é a Durabilidade, que vem separada
    if (task.kind === 'upkeep') return false;
    const taskId = idOf(task._id);
    const key = `task.completed:${taskId}`;
    const settings = await this.character.settingsOf(userId);
    if (gameStatus(settings) !== 'active') return false;
    if (await this.ledger.has(key)) return false;

    const tz = await this.character.tzOf(userId);
    const dayKey = localDayKey(completedAt, tz);
    const facts = taskRewardFacts(task);
    const trivial = isTrivialTask(facts);
    // Na migração retroativa não há "rajada": cada tarefa antiga vale cheio.
    const trivialsEarlierToday =
      trivial && !options.backfill
        ? await this.ledger.count(userId, {
            dayKey,
            kind: 'task-completed',
            'meta.trivial': true,
          })
        : 0;
    const modState = await this.character.modifierState(userId, completedAt);
    const longAnchor = modState.unlockedSkillIds?.includes('exec_long_anchor') ? 10 : 0;
    const comboWindow =
      resolveCharacterClass(modState.characterClass).anchorComboWindowMinutes + longAnchor;
    const anchorCombo = await this.anchorComboOf(userId, task, completedAt, comboWindow);
    const reward = rewardForTask(
      { ...facts, trivialsEarlierToday },
      CharacterService.weightsOf(settings),
    );
    const { reward: final, applied } = applyModifiers(
      reward,
      {
        source: 'task-completed',
        dayKey,
        seed: key,
        facts: {
          ...facts,
          trivial,
          anchorCombo,
          prevention: task.prevention === true,
          durability: modState.durability ?? null,
        },
      },
      activeModifiers(settings, modState),
    );
    const result = await this.ledger.record({
      userId,
      kind: 'task-completed',
      deltas: final,
      idempotencyKey: key,
      dayKey,
      occurredAt: completedAt,
      source: { event: 'task.completed', refId: taskId },
      explanation: final.explanation,
      modifiers: applied,
      meta: {
        trivial,
        ...(anchorCombo ? { anchorCombo: true } : {}),
        difficulty: facts.difficulty ?? null,
        pomodorosDid: facts.pomodorosDid ?? null,
        ...(options.backfill ? { backfill: true } : {}),
      },
    });
    if (result !== null && !options.backfill) {
      if (settings.lootDropsEnabled !== false) {
        await this.grantLoot(userId, task, taskId, completedAt, dayKey);
      }
      await this.character
        .restoreSanity(userId, SANITY_TUNING.recoveryOnQuest, { source: 'app', cause: 'quest' })
        .catch(() => undefined);
    }
    return result !== null;
  }

  /** A tarefa está presa a uma âncora tocada na hora e dentro da janela da classe? (Combo X2) */
  private async anchorComboOf(
    userId: string,
    task: Record<string, unknown>,
    completedAt: Date,
    windowMinutes: number,
  ): Promise<boolean> {
    const blockId = typeof task.anchorBlockId === 'string' ? task.anchorBlockId : '';
    const day = typeof task.anchorDay === 'string' ? task.anchorDay : '';
    if (!blockId || !day) return false;
    return comboActive(await this.anchors.comboFrom(userId, blockId, day), completedAt, windowMinutes);
  }

  /**
   * Butim da missão difícil, de marco ou de prevenção: um segundo lançamento (`bonus`) com o prêmio sorteado pela semente da tarefa.
   * Item que já caiu não cai de novo; sem item livre, o prêmio vira XP. A chave é única por tarefa.
   */
  private async grantLoot(
    userId: string,
    task: Record<string, unknown>,
    taskId: string,
    occurredAt: Date,
    dayKey: string,
  ): Promise<void> {
    const difficulty =
      task.difficult === null || task.difficult === undefined ? null : Number(task.difficult);
    const milestone = Boolean(task.milestoneId);
    const prevention = task.prevention === true;
    if (!deservesLootDrop(difficulty, milestone, prevention)) return;
    const key = `loot.drop:${taskId}`;
    if (await this.ledger.has(key)) return;

    const drop = rollDrop({
      seed: `task.completed:${taskId}`,
      difficulty,
      milestone,
      ownedItemIds: await this.ledger.lootItemIds(userId),
    });
    const prize = drop.kind === 'item' ? `item ${drop.itemId}` : `+${drop.xp} XP`;
    await this.ledger.record({
      userId,
      kind: 'bonus',
      deltas: { xp: drop.xp ?? 0 },
      idempotencyKey: key,
      dayKey,
      occurredAt,
      source: { event: 'task.completed', refId: taskId },
      explanation: [`Butim ${prevention ? 'de prevenção' : 'da missão'} (${drop.rarity}): ${prize}`],
      meta: {
        loot: {
          rarity: drop.rarity,
          kind: drop.kind,
          ...(drop.itemId ? { itemId: drop.itemId } : {}),
          ...(prevention ? { prevention: true } : {}),
          taskName: (typeof task.name === 'string' ? task.name : '').slice(0, 120),
        },
      },
    });
  }
}
