import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { AnchorCompletedEvent, AnchorUndoneEvent, DomainEventBus, DomainEvents } from '../shared/events';
import { userIdOr } from '../shared/user/default-user';
import { AnchorCompletion } from './anchor-completion.schema';
import { RoutineService } from './routine.service';
import {
  anchoredTaskState,
  anchorOccurrences,
  canStackMore,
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
    }));
  }

  /** O instante em que a âncora foi tocada naquele dia, ou `null`. É o que o Combo X2 consulta ao concluir a tarefa. */
  async completionAt(userId: string, blockId: string, day: string): Promise<Date | null> {
    const row = await this.model
      .findOne({ userId: userIdOr(userId), blockId: String(blockId), day: String(day) })
      .lean()
      .exec();
    return row ? new Date((row as unknown as { completedAt: Date }).completedAt) : null;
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

  /** Toque na âncora. Tocar de novo devolve o primeiro toque (não reinicia a janela do Combo). */
  async complete(
    userId: string | undefined,
    input: { blockId: string; day: string; label?: string; tzOffsetMinutes?: number },
    at: Date = new Date(),
  ): Promise<{ blockId: string; day: string; completedAt: string; alreadyDone: boolean }> {
    const owner = userIdOr(userId);
    // sem o fuso do cliente, só recusa o que ainda não começou em lugar nenhum do mundo
    if (minuteOfDay(at, input.day, input.tzOffsetMinutes ?? EARLIEST_TZ_OFFSET) < 0) {
      throw new BadRequestException('Este dia ainda não chegou: a âncora só pode ser marcada nele');
    }
    const manual = isManualAnchor(input.blockId);
    let name = (input.label ?? '').trim();
    let kind = 'manual';
    if (manual) {
      if (!name) throw new BadRequestException('A âncora avulsa precisa de um nome');
    } else {
      const block = (await this.routine.list(owner)).find((b) => b.id === input.blockId);
      if (!block) throw new NotFoundException('Bloco da rotina não encontrado');
      if (!block.isAnchor) throw new BadRequestException('Este bloco não é uma âncora');
      name = block.name;
      kind = block.kind;
    }
    const existing = await this.completionAt(owner, input.blockId, input.day);
    if (existing) {
      return {
        blockId: input.blockId,
        day: input.day,
        completedAt: existing.toISOString(),
        alreadyDone: true,
      };
    }
    await this.model.create({
      userId: owner,
      blockId: input.blockId,
      day: input.day,
      completedAt: at,
      label: manual ? name : null,
    });
    this.events.publish(
      DomainEvents.AnchorCompleted,
      new AnchorCompletedEvent(owner, input.blockId, input.day, name, at, kind),
    );
    return { blockId: input.blockId, day: input.day, completedAt: at.toISOString(), alreadyDone: false };
  }

  /** Desfaz o toque dado por engano: a âncora volta a esperar. O que já rendeu Combo continua valendo. */
  async undo(userId: string | undefined, blockId: string, day: string): Promise<{ undone: boolean }> {
    const owner = userIdOr(userId);
    const removed = await this.model
      .deleteOne({ userId: owner, blockId: String(blockId), day: String(day) })
      .exec();
    if (!removed.deletedCount) return { undone: false };
    const [blocks, left] = await Promise.all([this.routine.list(owner), this.completionsOf(owner, day)]);
    const kindOf = (id: string) => blocks.find((b) => b.id === id)?.kind ?? 'other';
    const kind = kindOf(blockId);
    this.events.publish(
      DomainEvents.AnchorUndone,
      new AnchorUndoneEvent(
        owner,
        blockId,
        day,
        kind,
        left.some((c) => kindOf(c.blockId) === kind),
      ),
    );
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
