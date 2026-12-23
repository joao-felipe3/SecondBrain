import { Injectable } from '@nestjs/common';
import { addDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import { AnchorService } from '../../routine/anchor.service';
import { RoutineService } from '../../routine/routine.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { coveredMinutes, occurrencesOf, type Occurrence } from '../rules/calendar.util';
import { SUGGESTION_TUNING } from '../rules/suggestion.util';
import { SuggestionsService } from './suggestions.service';
import { TaskLinksService, type TaskLinksView } from './task-links.service';

/** O bloco da rotina que a pessoa reservou para a tarefa: o próximo, ou o de hoje já confirmado. */
export interface BlockPlan {
  linkId: string;
  startsAt: string;
  endsAt: string;
  done: boolean;
}

const keyOf = (blockId: string, day: string, taskId: string) => `calendar:${blockId}:${day}:${taskId}`;

/** A rotina do app como fonte de progresso (Fase 15A, item 5): bloco planejado e, com atividade no horário, feito. */
@Injectable()
export class CalendarProgressService {
  constructor(
    private readonly suggestions: SuggestionsService,
    private readonly links: TaskLinksService,
    private readonly routine: RoutineService,
    private readonly anchors: AnchorService,
    private readonly pomodoro: PomodoroService,
    private readonly tasks: TaskRepository,
    private readonly character: CharacterService,
  ) {}

  /**
   * Olha os blocos vinculados que já terminaram. Só o horário não prova nada: é preciso ter havido trabalho na tarefa,
   * ou o toque na âncora. Roda quando a pessoa abre as sugestões, então a evidência que chega tarde também conta.
   */
  async refresh(userId: string, now: Date = new Date()): Promise<void> {
    if (!(await this.suggestions.sourceOn(userId, 'calendar'))) return;
    const links = await this.links.ofKinds(userId, ['event']);
    if (!links.length) return;
    const [blocks, open, tz] = await Promise.all([
      this.routine.list(userId),
      this.tasks.find({ ids: links.map((l) => l.taskId), concluded: false }),
      this.character.tzOf(userId),
    ]);
    const openIds = new Set(open.map((task) => task.id));
    const today = localDayKey(now, tz);
    const { expireDays } = SUGGESTION_TUNING;

    for (const block of blocks) {
      const linked = links.filter((l) => l.value === block.id && openIds.has(l.taskId));
      if (!linked.length) continue;
      const past = occurrencesOf(block, addDays(today, 1 - expireDays), expireDays, tz).filter(
        (o) => o.endedAt <= now,
      );
      for (const occurrence of past) {
        for (const link of linked) {
          // antes do dia do vínculo, o bloco ainda não era desta tarefa
          if (occurrence.day < localDayKey(link.createdAt, tz)) continue;
          const evidenceKey = keyOf(block.id, occurrence.day, link.taskId);
          if (await this.suggestions.statusOf(userId, evidenceKey)) continue;
          const activity = await this.activityIn(userId, link.taskId, occurrence);
          const touched =
            block.isAnchor &&
            linked.length === 1 &&
            (await this.anchors.completionAt(userId, block.id, occurrence.day)) !== null;
          if (activity < SUGGESTION_TUNING.minSessionMinutes && !touched) continue;
          await this.suggestions.propose(
            userId,
            {
              kind: 'session',
              source: 'calendar',
              evidenceKey,
              taskId: link.taskId,
              startedAt: occurrence.startedAt,
              endedAt: occurrence.endedAt,
              confidence: 0.5 + 0.4 * (activity / block.durationMinutes),
              reason:
                activity > 0
                  ? `Bloco “${block.name}”, com ${activity} min de atividade nele`
                  : `Bloco “${block.name}”, que você marcou como feito`,
            },
            now,
          );
        }
      }
    }
  }

  /** Os vínculos da tarefa, com o horário planejado de cada bloco da rotina. */
  async linksWithPlans(
    userId: string,
    taskId: string,
    now: Date = new Date(),
  ): Promise<TaskLinksView & { plans: BlockPlan[] }> {
    const view = await this.links.view(userId, taskId);
    const events = view.links.filter((link) => link.kind === 'event');
    if (!events.length) return { ...view, plans: [] };
    const [blocks, tz] = await Promise.all([this.routine.list(userId), this.character.tzOf(userId)]);
    const today = localDayKey(now, tz);
    const plans: BlockPlan[] = [];
    for (const link of events) {
      const block = blocks.find((b) => b.id === link.value);
      if (!block) continue;
      // desde ontem: um bloco que passa da meia-noite ainda pode estar valendo
      for (const occurrence of occurrencesOf(block, addDays(today, -1), 9, tz)) {
        const over = occurrence.endedAt <= now;
        if (over && occurrence.day !== today) continue;
        const status = over
          ? await this.suggestions.statusOf(userId, keyOf(block.id, occurrence.day, taskId))
          : null;
        const done = status === 'accepted' || status === 'edited';
        if (over && !done) continue;
        plans.push({
          linkId: link.id,
          startsAt: occurrence.startedAt.toISOString(),
          endsAt: occurrence.endedAt.toISOString(),
          done,
        });
        break;
      }
    }
    return { ...view, plans };
  }

  /** Minutos do bloco em que algo mostrou trabalho nesta tarefa: o cronômetro ou outra fonte ligada. */
  private async activityIn(userId: string, taskId: string, block: Occurrence): Promise<number> {
    const [timed, deduced] = await Promise.all([
      this.pomodoro.workedOn(userId, taskId, block.startedAt, block.endedAt),
      this.suggestions.seenOn(userId, taskId, block.startedAt, block.endedAt),
    ]);
    return coveredMinutes(block, [...timed, ...deduced]);
  }
}
