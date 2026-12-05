import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TaskCompletedEvent, TaskRecurringSkippedEvent } from '../../tasks/events/task.events';
import { ConsistencyService } from '../services/consistency.service';
import { PomodoroSessionLoggedEvent } from '../../pomodoro/pomodoro.events';
import { SettingsUpdatedEvent } from '../../settings/settings.events';
import { HpService } from '../services/hp.service';
import { GameLedgerService } from '../services/game-ledger.service';
import { CharacterService, DEFAULT_GAME_USER_ID } from '../services/character.service';
import { gameStatus } from '../rules/character-snapshot.util';
import { activeModifiers } from '../rules/active-modifiers';
import { applyModifiers } from '../rules/reward-modifiers';
import { localDayKey } from '../rules/game-days.util';
import {
  isTrivialTask,
  rewardForFocus,
  rewardForTask,
  type TaskRewardInput,
} from '../rules/reward-rules.util';

/** Id do Mongo (ObjectId ou texto) como texto. */
const idOf = (value: unknown): string =>
  value === null || value === undefined ? '' : (value as { toString(): string }).toString();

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
  };
}

/**
 * Escuta os eventos do domínio e lança ganhos no razão. `tasks` e `pomodoro` nunca chamam a gamificação (Fase 7,
 * item 2). Pausado ou desligado: nada é lançado. Um erro aqui nunca derruba quem emitiu o evento.
 */
@Injectable()
export class GameEventsListener {
  private readonly logger = new Logger(GameEventsListener.name);

  constructor(
    private readonly ledger: GameLedgerService,
    private readonly character: CharacterService,
    private readonly hp: HpService,
    private readonly consistency: ConsistencyService,
  ) {}

  /** Hábito pulado (`task.recurring_skipped`): fica no razão e protege o streak daquele dia, sem XP. */
  @OnEvent('task.recurring_skipped', { async: true })
  async onRecurringSkipped(event: TaskRecurringSkippedEvent): Promise<void> {
    const task = event?.task as unknown as Record<string, unknown> | undefined;
    const taskId = idOf(task?._id);
    if (!taskId) return;
    try {
      const tz = await this.character.tzOf(DEFAULT_GAME_USER_ID);
      const at = event.skippedAt ?? new Date();
      await this.ledger.record({
        userId: DEFAULT_GAME_USER_ID,
        kind: 'habit-skipped',
        deltas: {},
        idempotencyKey: `task.recurring_skipped:${taskId}`,
        dayKey: localDayKey(at, tz),
        occurredAt: at,
        source: { event: 'task.recurring_skipped', refId: taskId },
        explanation: ['Ocorrência de hábito pulada: a sequência continua'],
      });
    } catch (error) {
      this.logger.error(`Falha ao registrar o hábito pulado ${taskId}`, error as Error);
    }
  }

  /**
   * Voltar da pausa, religar o jogo ou mexer nas penalidades nunca cobra o passado: os dias até ontem passam como
   * acertados, sem perda.
   */
  @OnEvent('settings.updated', { async: true })
  async onSettingsUpdated(event: SettingsUpdatedEvent): Promise<void> {
    if (!event?.userId || !event.changed || !Object.keys(event.changed).length) return;
    try {
      await this.hp.forgiveUntilYesterday(event.userId);
      await this.consistency.forgiveStreakUntilYesterday(event.userId);
    } catch (error) {
      this.logger.error(`Falha ao acertar o HP de ${event.userId}`, error as Error);
    }
  }

  @OnEvent('task.completed', { async: true })
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const task = event?.task as unknown as Record<string, unknown> | undefined;
    const taskId = idOf(task?._id);
    if (!taskId) return;
    try {
      await this.grantTask(DEFAULT_GAME_USER_ID, task!, event.completedAt ?? new Date());
    } catch (error) {
      this.logger.error(`Falha ao lançar XP da tarefa ${taskId}`, error as Error);
    }
  }

  @OnEvent('pomodoro.session_logged', { async: true })
  async onSessionLogged(event: PomodoroSessionLoggedEvent): Promise<void> {
    const session = event?.session;
    if (!session?.id) return;
    const userId = event.userId || DEFAULT_GAME_USER_ID;
    try {
      const settings = await this.character.settingsOf(userId);
      if (gameStatus(settings) !== 'active') return;
      const reward = rewardForFocus(session, CharacterService.weightsOf(settings));
      if (!reward.xp && !reward.coins) return;

      const tz = await this.character.tzOf(userId);
      const occurredAt = new Date(session.endedAt ?? Date.now());
      const dayKey = localDayKey(occurredAt, tz);
      const key = focusSessionKey(userId, session.kind, session.startedAt);
      const { reward: final, applied } = applyModifiers(
        reward,
        { source: 'focus-session', dayKey, seed: key, facts: { ...session } },
        activeModifiers(settings, await this.character.modifierState(userId, occurredAt)),
      );
      await this.ledger.record({
        userId,
        kind: 'focus-session',
        deltas: final,
        idempotencyKey: key,
        dayKey,
        occurredAt,
        source: { event: 'pomodoro.session_logged', refId: session.id },
        explanation: final.explanation,
        modifiers: applied,
        meta: {
          taskId: session.taskId,
          sessionKind: session.kind,
          completed: session.completed,
          minutes: Math.round(session.actualSeconds / 60),
        },
      });
    } catch (error) {
      this.logger.error(`Falha ao lançar XP da sessão ${session.id}`, error as Error);
    }
  }

  /** Lança o ganho de uma tarefa concluída (usado pelo evento e pela migração retroativa). */
  async grantTask(
    userId: string,
    task: Record<string, unknown>,
    completedAt: Date,
    options: { backfill?: boolean } = {},
  ): Promise<boolean> {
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
    const reward = rewardForTask(
      { ...facts, trivialsEarlierToday },
      CharacterService.weightsOf(settings),
    );
    const { reward: final, applied } = applyModifiers(
      reward,
      { source: 'task-completed', dayKey, seed: key, facts: { ...facts, trivial } },
      activeModifiers(settings, await this.character.modifierState(userId, completedAt)),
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
        difficulty: facts.difficulty ?? null,
        pomodorosDid: facts.pomodorosDid ?? null,
        ...(options.backfill ? { backfill: true } : {}),
      },
    });
    return result !== null;
  }
}
