import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../tasks/repositories/task.repository';
import {
  AnchorCompletedEvent,
  AnchorSkippedEvent,
  AnchorUndoneEvent,
  DomainEventBus,
  DomainEvents,
} from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import { AnchorCompletion } from './anchor-completion.schema';
import { RoutineService } from './routine.service';
import {
  anchoredTaskState,
  anchorOccurrences,
  canStackMore,
  isLateTouch,
  isManualAnchor,
  minuteOfDay,
  substituteAnchor,
  type AnchoredTaskState,
  type AnchorOccurrence,
} from './anchor.util';
import { isDayKey } from './routine.util';

export interface AnchoredTaskView {
  id: string;
  name: string;
  kind: 'quest' | 'upkeep';
  concluded: boolean;
  state: AnchoredTaskState;
}

export interface AnchorView extends AnchorOccurrence {
  /** Tarefas presas à âncora (até 3), com a situação de cada uma. */
  stack: AnchoredTaskView[];
  /** Sugestão de outra âncora quando esta ficou sem registro. Nunca é aplicada sozinha. */
  substitute: { blockId: string; name: string; start: number } | null;
}

export interface AnchorDayView {
  day: string;
  anchors: AnchorView[];
}

export interface AnchorAnswer {
  blockId: string;
  day: string;
  /** Quando foi respondida (feita ou pulada). */
  completedAt: string;
  skipped: boolean;
  alreadyDone: boolean;
}

export interface FirstQuestView {
  task: { id: string; name: string } | null;
  /** Quantas Quests abertas há na pilha (para o "trocar" saber quando acabou). */
  available: number;
}

/** `Date#getTimezoneOffset` do primeiro lugar do mundo a mudar de dia (UTC+14). */
const EARLIEST_TZ_OFFSET = -840;

/** Âncoras da rotina: o toque do usuário, a pilha de tarefas e a janela do Combo X2 (a conta do ganho fica na gamificação). */
@Injectable()
export class AnchorService {
  constructor(
    @InjectModel(AnchorCompletion.name) private readonly model: Model<AnchorCompletion>,
    private readonly routine: RoutineService,
    private readonly tasks: TaskRepository,
    private readonly events: DomainEventBus,
  ) {}

  private async completionsOf(userId: string, day: string) {
    const rows = await this.model
      .find({ userId: String(userId), day: String(day) })
      .lean()
      .exec();
    return (rows as unknown as Array<Record<string, unknown>>).map((row) => ({
      blockId: String(row.blockId),
      completedAt: new Date(row.completedAt as Date),
      label: (row.label as string | null) ?? null,
      skipped: row.skipped === true,
      late: row.late === true,
    }));
  }

  private async answerOf(userId: string, blockId: string, day: string) {
    const row = (await this.model
      .findOne({ userId: userIdOr(userId), blockId: String(blockId), day: String(day) })
      .lean()
      .exec()) as unknown as { completedAt: Date; skipped?: boolean; late?: boolean } | null;
    return (
      row && {
        at: new Date(row.completedAt),
        skipped: row.skipped === true,
        late: row.late === true,
      }
    );
  }

  /** O instante em que a âncora aconteceu naquele dia, ou `null` (sem toque ou pulada). */
  async completionAt(userId: string, blockId: string, day: string): Promise<Date | null> {
    const answer = await this.answerOf(userId, blockId, day);
    return answer && !answer.skipped ? answer.at : null;
  }

  /** De quando corre a janela do Combo X2, ou `null`: sem toque, pulada ou tocada muito depois do horário. */
  async comboFrom(userId: string, blockId: string, day: string): Promise<Date | null> {
    const answer = await this.answerOf(userId, blockId, day);
    return answer && !answer.skipped && !answer.late ? answer.at : null;
  }

  /** Quantas refeições do dia foram feitas e quantas foram puladas, entre as respondidas. */
  async mealsOn(userId: string, day: string): Promise<{ ate: number; skipped: number }> {
    const owner = userIdOr(userId);
    const [blocks, answers] = await Promise.all([
      this.routine.list(owner),
      this.completionsOf(owner, day),
    ]);
    const meals = new Set(blocks.filter((b) => b.kind === 'meal').map((b) => b.id));
    const answered = answers.filter((a) => meals.has(a.blockId));
    const skipped = answered.filter((a) => a.skipped).length;
    return { ate: answered.length - skipped, skipped };
  }

  /** As âncoras do dia, com a pilha de tarefas de cada uma e a substituta sugerida. */
  async day(
    userId: string | undefined,
    day: string,
    tzOffsetMinutes = 0,
    now: Date = new Date(),
  ): Promise<AnchorDayView> {
    const owner = userIdOr(userId);
    if (!isDayKey(day)) throw new BadRequestException('O dia precisa ser AAAA-MM-DD');
    const [blocks, completions] = await Promise.all([
      this.routine.inForce(owner, day),
      this.completionsOf(owner, day),
    ]);
    const occurrences = anchorOccurrences(
      blocks,
      day,
      completions,
      minuteOfDay(now, day, tzOffsetMinutes),
      tzOffsetMinutes,
    );
    const anchors: AnchorView[] = [];
    for (const occurrence of occurrences) {
      const stack = await this.stackOf(occurrence, day, now);
      const next = substituteAnchor(occurrence, occurrences);
      anchors.push({
        ...occurrence,
        stack,
        substitute: next ? { blockId: next.blockId, name: next.name, start: next.start } : null,
      });
    }
    return { day, anchors };
  }

  private async stackOf(
    occurrence: AnchorOccurrence,
    day: string,
    now: Date,
  ): Promise<AnchoredTaskView[]> {
    const rows = await this.tasks.find({ anchoredTo: { blockId: occurrence.blockId, day } });
    const state = anchoredTaskState(occurrence, now);
    return rows.map((task) => ({
      id: task.id,
      name: task.name,
      kind: task.kind ?? 'quest',
      concluded: task.isConcluded === true,
      state,
    }));
  }

  /**
   * Resposta à âncora: aconteceu ou, numa refeição, `skipped` (pulei). Tocar de novo devolve a primeira resposta (não
   * reinicia a janela do Combo); para trocar, desfaz-se antes.
   */
  async complete(
    userId: string | undefined,
    input: {
      blockId: string;
      day: string;
      label?: string;
      tzOffsetMinutes?: number;
      skipped?: boolean;
    },
    at: Date = new Date(),
  ): Promise<AnchorAnswer> {
    const owner = userIdOr(userId);
    // sem o fuso do cliente, só recusa o que ainda não começou em lugar nenhum do mundo
    if (minuteOfDay(at, input.day, input.tzOffsetMinutes ?? EARLIEST_TZ_OFFSET) < 0) {
      throw new BadRequestException('Este dia ainda não chegou: a âncora só pode ser marcada nele');
    }
    const manual = isManualAnchor(input.blockId);
    let name = (input.label ?? '').trim();
    let kind = 'manual';
    let late = false;
    const skipped = input.skipped === true;
    if (manual) {
      if (!name) throw new BadRequestException('A âncora avulsa precisa de um nome');
    } else {
      const block = (await this.routine.list(owner)).find((b) => b.id === input.blockId);
      if (!block) throw new NotFoundException('Bloco da rotina não encontrado');
      if (!block.isAnchor) throw new BadRequestException('Este bloco não é uma âncora');
      name = block.name;
      kind = block.kind;
      // sem o fuso do cliente não se sabe a hora do toque: na dúvida, vale
      late =
        input.tzOffsetMinutes !== undefined &&
        isLateTouch(block, input.day, minuteOfDay(at, input.day, input.tzOffsetMinutes));
    }
    if (skipped && kind !== 'meal') throw new BadRequestException('Só uma refeição pode ser pulada');
    const existing = await this.answerOf(owner, input.blockId, input.day);
    if (existing) {
      return {
        blockId: input.blockId,
        day: input.day,
        completedAt: existing.at.toISOString(),
        skipped: existing.skipped,
        alreadyDone: true,
      };
    }
    await this.model.create({
      userId: owner,
      blockId: input.blockId,
      day: input.day,
      completedAt: at,
      label: manual ? name : null,
      skipped,
      late,
    });
    if (skipped) {
      this.events.publish(
        DomainEvents.AnchorSkipped,
        new AnchorSkippedEvent(owner, input.blockId, input.day, kind),
      );
    } else {
      this.events.publish(
        DomainEvents.AnchorCompleted,
        new AnchorCompletedEvent(owner, input.blockId, input.day, name, at, kind),
      );
    }
    return {
      blockId: input.blockId,
      day: input.day,
      completedAt: at.toISOString(),
      skipped,
      alreadyDone: false,
    };
  }

  /** Desfaz a resposta dada por engano (aconteceu ou pulei): a âncora volta a esperar. O que já rendeu Combo continua valendo. */
  async undo(userId: string | undefined, blockId: string, day: string): Promise<{ undone: boolean }> {
    const owner = userIdOr(userId);
    const removed = await this.model
      .deleteOne({ userId: owner, blockId: String(blockId), day: String(day) })
      .exec();
    if (!removed.deletedCount) return { undone: false };
    const kind = (await this.routine.list(owner)).find((b) => b.id === blockId)?.kind ?? 'other';
    this.events.publish(DomainEvents.AnchorUndone, new AnchorUndoneEvent(owner, blockId, day, kind));
    return { undone: true };
  }

  /** Prende a tarefa à âncora do dia. Até 3 por âncora; trocar a própria âncora não conta em dobro. */
  async attach(userId: string | undefined, input: { taskId: string; blockId: string; day: string }) {
    const owner = userIdOr(userId);
    const task = await this.tasks.findById(input.taskId);
    if (!task) throw new NotFoundException('Tarefa não encontrada');
    if (!isManualAnchor(input.blockId)) {
      const block = (await this.routine.list(owner)).find((b) => b.id === input.blockId);
      if (!block?.isAnchor) throw new BadRequestException('Este bloco não é uma âncora');
    }
    const stack = await this.tasks.find({ anchoredTo: { blockId: input.blockId, day: input.day } });
    const already = stack.some((t) => t.id === input.taskId);
    if (!already && !canStackMore(stack.length)) {
      throw new BadRequestException('A âncora já tem 3 tarefas presas');
    }
    await this.tasks.update(input.taskId, { anchorBlockId: input.blockId, anchorDay: input.day });
    return { taskId: input.taskId, blockId: input.blockId, day: input.day };
  }

  /** Solta a tarefa da âncora (ela volta a ser uma tarefa comum). */
  async detach(taskId: string) {
    const updated = await this.tasks.update(taskId, { anchorBlockId: null, anchorDay: null });
    if (!updated) throw new NotFoundException('Tarefa não encontrada');
    return { taskId };
  }

  /** A primeira Quest aberta da pilha depois da âncora. `skip` é o "trocar": pula para a seguinte. */
  async firstQuest(
    userId: string | undefined,
    blockId: string,
    day: string,
    skip = 0,
  ): Promise<FirstQuestView> {
    userIdOr(userId);
    const stack = await this.tasks.find(
      { anchoredTo: { blockId, day }, concluded: false },
      {
        sort: [
          ['priority', -1],
          ['deadline', 1],
        ],
      },
    );
    const quests = stack.filter((t) => (t.kind ?? 'quest') === 'quest');
    const pick = quests[skip % Math.max(quests.length, 1)];
    return { task: pick ? { id: pick.id, name: pick.name } : null, available: quests.length };
  }
}
