import { Injectable } from '@nestjs/common';
import {
  DomainEvents,
  OnDomainEvent,
  idText,
  type GameRewardGrantedEvent,
  type PomodoroSessionLoggedEvent,
  type TaskCompletedEvent,
  type VitalChangedEvent,
} from '../../shared/events';
import { CombatService } from '../services/combat.service';
import { CriticalStrikeService } from '../services/critical-strike.service';
import { RogueliteService } from '../services/roguelite.service';

@Injectable()
export class CombatEventsListener {
  constructor(
    private readonly combat: CombatService,
    private readonly criticalStrike: CriticalStrikeService,
    private readonly roguelite: RogueliteService,
  ) {}

  /** Perdeu vida: se zerou e o Roguelite está ligado, recua ao acampamento. */
  @OnDomainEvent(DomainEvents.GameRewardGranted)
  async onRewardGranted(event: GameRewardGrantedEvent): Promise<void> {
    if (event.deltas.hp < 0) await this.roguelite.evaluateAndRetreat(event.userId);
  }

  /** Sanidade zerada pelo foco longo ou pelo estresse. Interrupção e prazo já chamam o Recuo onde cobram. */
  @OnDomainEvent(DomainEvents.VitalChanged)
  async onVitalChanged(event: VitalChangedEvent): Promise<void> {
    const pressure = event.cause === 'long-focus' || event.cause === 'stress';
    if (pressure && event.vital === 'sanity' && event.value <= 0) {
      await this.roguelite.evaluateAndRetreat(event.userId);
    }
  }

  @OnDomainEvent(DomainEvents.PomodoroSessionLogged)
  async onPomodoroSessionLogged(event: PomodoroSessionLoggedEvent): Promise<void> {
    const { session, userId } = event;
    if (session.kind === 'short-break' || session.kind === 'long-break') {
      return;
    }
    // sessão feita sem internet, que só chegou agora: o combate de hoje já é de outro foco
    const { startedAt } = await this.combat.getState(userId);
    if (startedAt && new Date(session.endedAt) < new Date(startedAt)) return;

    const quiet = session.kind === 'maker' && session.completed && !session.interruptionCount;
    // a sessão só traz o que a pessoa registrou; o que o Guardião viu está no combate
    if (quiet && !(await this.combat.distractedSince(userId, new Date(session.startedAt)))) {
      await this.criticalStrike.triggerCleanMakerBlock(userId, {
        sessionId: session.id,
        taskId: session.taskId,
        interruptionCount: session.interruptionCount ?? 0,
      });
    }

    await this.combat.finishCombat(userId, { completed: false });
  }

  @OnDomainEvent(DomainEvents.TaskCompleted)
  async onTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const state = await this.combat.getState(event.userId);
    const taskId = idText(event.task._id);
    if (state.taskId && state.taskId === taskId) {
      await this.combat.finishCombat(event.userId, { completed: true });
    } else if (taskId) {
      await this.combat.defeatEntityForTask(event.userId, taskId);
    }
  }
}
