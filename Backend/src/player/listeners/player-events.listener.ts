import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { TaskCompletedEvent } from '../../tasks/events/task.events';
import { POMODORO_SESSION_LOGGED, PomodoroSessionLoggedEvent } from '../../pomodoro/pomodoro.events';
import { PlayerService } from '../player.service';
import { sessionXp, taskXp } from '../player.levels';

/**
 * Tarefas não têm dono (o backend não tem login): o XP de tarefa vai para o mesmo usuário padrão que o plano do
 * dia e a captura rápida já usam. Sessões de pomodoro trazem o `userId` de quem focou.
 */
export const DEFAULT_PLAYER_ID = 'default-user';

/** Ganhos de XP a partir do que já acontece no sistema (fase 6, #9). */
@Injectable()
export class PlayerEventsListener {
  private readonly logger = new Logger(PlayerEventsListener.name);

  constructor(private readonly playerService: PlayerService) {}

  @OnEvent('task.completed', { async: true })
  async handleTaskCompleted(event: TaskCompletedEvent): Promise<void> {
    const task = event.task;
    const id = task?._id ? String(task._id) : '';
    if (!id) return;
    try {
      await this.playerService.award(DEFAULT_PLAYER_ID, 'task', id, taskXp(task.experience), task.name ?? '');
    } catch (error) {
      this.logger.error(`Falha ao dar XP pela tarefa ${id}`, error);
    }
  }

  @OnEvent(POMODORO_SESSION_LOGGED, { async: true })
  async handleSessionLogged(event: PomodoroSessionLoggedEvent): Promise<void> {
    const amount = sessionXp(event.kind, event.completed);
    if (!amount) return;
    // a fila de reenvio do frontend pode mandar a mesma sessão duas vezes: tipo + início identificam a sessão
    const sourceId = `${event.kind}:${new Date(event.startedAt).toISOString()}`;
    try {
      await this.playerService.award(
        event.userId,
        'pomodoro',
        sourceId,
        amount,
        event.kind === 'focus' ? 'Pomodoro de foco' : 'Sprint',
      );
    } catch (error) {
      this.logger.error(`Falha ao dar XP pela sessão ${sourceId}`, error);
    }
  }
}
