import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { dueTimeOf } from '../../tasks/domain/task-order';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { DayClosedEvent, DomainEventBus, DomainEvents } from '../../shared/events';
import { userIdOr } from '../../shared/user/default-user';
import { AnchorService } from '../anchor.service';
import { DayLayoutService } from '../day-layout/day-layout.service';
import { SplitStepsAiService } from '../../ai/services/tasks/split-steps-ai.service';
import { canStackMore, dayStartMs } from '../anchor.util';
import { addDays, isDayKey } from '../routine.util';
import { DayClosing, type ClosingItemRecord } from './day-closing.schema';
import {
  CLOSING_TUNING,
  cleanSteps,
  destinationOf,
  isPendingOfDay,
  withSteps,
  type ClosingDestination,
} from './closing.util';

export interface ClosingTaskView {
  id: string;
  name: string;
  kind: 'quest' | 'upkeep';
  minutes: number;
}

export interface ClosingView {
  day: string;
  /** O encerramento já feito neste dia, ou `null`. */
  closed: { closedAt: string; late: boolean; preparedCount: number; shelvedCount: number } | null;
  /** O que ficou aberto: o destino de cada um é escolhido no ritual (sem escolha, guardar). */
  pending: ClosingTaskView[];
  /** Quests abertas que cabem como preparo para amanhã. */
  suggestions: ClosingTaskView[];
  /** A primeira âncora do dia seguinte, onde o preparo se prende; `null` se a rotina não tem âncora amanhã. */
  tomorrow: {
    day: string;
    anchor: { blockId: string; name: string; start: number } | null;
    slots: number;
  };
  /** Quantas tarefas estão guardadas na estante. */
  parkedCount: number;
}

export interface ClosingResult {
  day: string;
  alreadyClosed: boolean;
  closedAt: string;
  prepared: Array<{ taskId: string; name: string; anchored: boolean }>;
  items: ClosingItemRecord[];
  /** Itens que pediam âncora amanhã mas não couberam (a âncora tem até 3 tarefas) ou não há âncora: ficaram guardados. */
  notAnchored: string[];
}

const toView = (task: TaskRecord): ClosingTaskView => ({
  id: task.id,
  name: task.name,
  kind: task.kind ?? 'quest',
  minutes: Math.max(0, (task.pomodorosPlanned ?? 0) - (task.pomodorosDid ?? 0)) * 30,
});

/** Ritual "Encerrar o dia" (Fase 9, Fatia 6): fecha loops, prepara o amanhã e guarda o que sobrou, sem punir. */
@Injectable()
export class ClosingService {
  constructor(
    @InjectModel(DayClosing.name) private readonly model: Model<DayClosing>,
    private readonly tasks: TaskRepository,
    private readonly anchors: AnchorService,
    private readonly events: DomainEventBus,
    private readonly stepsAi: SplitStepsAiService,
    private readonly layouts: DayLayoutService,
  ) {}

  private async closingOf(userId: string, day: string): Promise<DayClosing | null> {
    return await this.model
      .findOne({ userId: String(userId), day: String(day) })
      .lean()
      .exec();
  }

  /** Quando cada um destes dias foi encerrado; dia sem ritual não aparece. */
  async closedAtOf(userId: string, days: string[]): Promise<Map<string, Date>> {
    const found = await this.model
      .find({ userId: String(userId), day: { $in: days.map(String) } })
      .select({ day: 1, closedAt: 1 })
      .lean()
      .exec();
    return new Map(found.map(({ day, closedAt }) => [day, closedAt]));
  }

  private assertDay(day: string) {
    if (!isDayKey(day)) throw new BadRequestException('O dia precisa ser AAAA-MM-DD');
  }

  /** A primeira âncora do dia seguinte e quantas vagas ela ainda tem. */
  private async tomorrowOf(userId: string, day: string, tz: number): Promise<ClosingView['tomorrow']> {
    const tomorrow = addDays(day, 1);
    const view = await this.anchors.day(userId, tomorrow, tz);
    const first = view.anchors[0];
    return {
      day: tomorrow,
      anchor: first ? { blockId: first.blockId, name: first.name, start: first.start } : null,
      slots: first ? Math.max(0, 3 - first.stack.length) : 0,
    };
  }

  async view(
    userId: string | undefined,
    day: string,
    tz = 0,
    extraIds: string[] = [],
  ): Promise<ClosingView> {
    const owner = userIdOr(userId);
    this.assertDay(day);
    const [closing, open, tomorrow, parkedCount, layout] = await Promise.all([
      this.closingOf(owner, day),
      this.tasks.find({ concluded: false, done: false, shelved: false }),
      this.tomorrowOf(owner, day, tz),
      this.tasks.count({ shelf: 'parked' }),
      this.layouts.get(owner, day),
    ]);
    // o plano salvo vale para todo aparelho; a lista do cliente só cobre o dia que ainda não subiu
    const extra = new Set(layout.savedAt ? layout.placements.map((p) => p.taskId) : extraIds);
    const pendingRows = open.filter((t) => isPendingOfDay(t, day, tz) || extra.has(t.id));
    const pendingIds = new Set(pendingRows.map((t) => t.id));
    const suggestions = open
      .filter((t) => (t.kind ?? 'quest') === 'quest' && !pendingIds.has(t.id) && !t.anchorBlockId)
      .sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0) || dueTimeOf(a) - dueTimeOf(b))
      .slice(0, 8);
    return {
      day,
      closed: closing
        ? {
            closedAt: new Date(closing.closedAt).toISOString(),
            late: closing.late === true,
            preparedCount: closing.prepared?.length ?? 0,
            shelvedCount: (closing.items ?? []).filter((i) => i.destination !== 'anchor').length,
          }
        : null,
      pending: pendingRows.map(toView),
      suggestions: suggestions.map(toView),
      tomorrow,
      parkedCount,
    };
  }

  /**
   * Fecha o dia. Fechar de novo devolve o primeiro encerramento sem mexer em nada. O que não recebeu destino é guardado:
   * nada é apagado nem punido.
   */
  async close(
    userId: string | undefined,
    input: {
      day: string;
      tzOffsetMinutes?: number;
      prepare?: Array<{ taskId?: string; name?: string }>;
      items?: Array<{ taskId: string; destination?: string; steps?: string[] }>;
      late?: boolean;
    },
    at: Date = new Date(),
  ): Promise<ClosingResult> {
    const owner = userIdOr(userId);
    this.assertDay(input.day);
    const tz = input.tzOffsetMinutes ?? 0;
    const existing = await this.closingOf(owner, input.day);
    if (existing) {
      return {
        day: input.day,
        alreadyClosed: true,
        closedAt: new Date(existing.closedAt).toISOString(),
        prepared: existing.prepared ?? [],
        items: existing.items ?? [],
        notAnchored: [],
      };
    }

    const tomorrow = await this.tomorrowOf(owner, input.day, tz);
    const anchorId = tomorrow.anchor?.blockId ?? null;
    let slots = tomorrow.slots;
    const notAnchored: string[] = [];
    const attach = async (taskId: string): Promise<boolean> => {
      if (!anchorId || !canStackMore(3 - slots)) return false;
      await this.anchors.attach(owner, { taskId, blockId: anchorId, day: tomorrow.day });
      slots -= 1;
      return true;
    };

    // 1) o preparo para o "Eu de amanhã": até 3 itens, existentes ou novos
    const prepared: ClosingResult['prepared'] = [];
    for (const entry of (input.prepare ?? []).slice(0, CLOSING_TUNING.prepareMax)) {
      let task: TaskRecord | null = null;
      if (entry.taskId) task = await this.tasks.findById(entry.taskId);
      else if (entry.name?.trim()) {
        task = await this.tasks.create({
          name: entry.name.trim().slice(0, 120),
          userId: owner,
          kind: 'quest',
          pomodorosPlanned: 1,
          deadline: new Date(dayStartMs(tomorrow.day, tz) + 1439 * 60_000),
        });
      }
      if (!task || task.isConcluded) continue;
      const anchored = await attach(task.id);
      prepared.push({ taskId: task.id, name: task.name, anchored });
    }

    // 2) as pendências: cada uma vai para o destino escolhido (ou para a estante)
    const items: ClosingItemRecord[] = [];
    const seen = new Set(prepared.map((p) => p.taskId));
    for (const entry of input.items ?? []) {
      if (seen.has(entry.taskId)) continue;
      seen.add(entry.taskId);
      const task = await this.tasks.findById(entry.taskId);
      // concluída com o painel aberto (outra aba, uma sugestão aceita): não vai para a estante
      if (!task || task.isConcluded) continue;
      let destination: ClosingDestination = destinationOf(entry.destination);
      if (destination === 'anchor' && !(await attach(task.id))) {
        notAnchored.push(task.id);
        destination = 'park';
      }
      if (destination === 'park') {
        await this.tasks.update(task.id, { shelf: 'parked', shelvedDay: input.day });
      } else if (destination === 'archive') {
        await this.tasks.update(task.id, { shelf: 'archived', shelvedDay: input.day });
      } else if (destination === 'split') {
        const steps = cleanSteps(entry.steps);
        await this.tasks.update(task.id, {
          shelf: 'parked',
          shelvedDay: input.day,
          ...(steps.length ? { checklist: withSteps(task.checklist, steps) } : {}),
        });
      }
      items.push({ taskId: task.id, name: task.name, destination });
    }

    await this.model.create({
      userId: owner,
      day: input.day,
      closedAt: at,
      late: input.late === true,
      prepared,
      items,
    });
    this.events.publish(
      DomainEvents.DayClosed,
      new DayClosedEvent(
        owner,
        input.day,
        at,
        prepared.length,
        items.filter((i) => i.destination !== 'anchor').length,
        input.late === true,
      ),
    );
    return {
      day: input.day,
      alreadyClosed: false,
      closedAt: at.toISOString(),
      prepared,
      items,
      notAnchored,
    };
  }

  /**
   * Micro-passos sugeridos pela IA para uma tarefa que ficou aberta, a partir do que a tarefa já diz (descrição,
   * projeto, tamanho) e do contexto que a pessoa digitou. Só sugere: quem decide é a pessoa, no campo de passos.
   */
  async suggestSteps(
    userId: string | undefined,
    input: { taskId: string; day: string; hint?: string; existingSteps?: string[] },
  ) {
    const owner = userIdOr(userId);
    this.assertDay(input.day);
    const task = await this.tasks.findById(input.taskId);
    if (!task) throw new NotFoundException('Tarefa não encontrada');
    return this.stepsAi.suggest(owner, input.day, {
      name: task.name,
      description: task.description,
      definitionOfDone: task.definitionOfDone,
      project: task.project,
      kind: task.kind ?? 'quest',
      minutes: toView(task).minutes,
      existingSteps: cleanSteps(input.existingSteps ?? []),
      hint: input.hint?.trim() || undefined,
    });
  }

  /** O que está guardado na estante (a revisão semanal mostra esta lista). */
  async shelf(userId: string | undefined) {
    userIdOr(userId);
    const rows = await this.tasks.find({ shelf: 'parked', concluded: false });
    return rows
      .map((t) => ({ ...toView(t), shelvedDay: t.shelvedDay ?? null }))
      .sort((a, b) => String(a.shelvedDay).localeCompare(String(b.shelvedDay)));
  }

  /** Traz a tarefa de volta da estante (guardada ou arquivada): ela volta ao jogo como estava. */
  async returnFromShelf(taskId: string) {
    const updated = await this.tasks.update(taskId, { shelf: null, shelvedDay: null });
    if (!updated) throw new NotFoundException('Tarefa não encontrada');
    return { taskId };
  }

  /** Arquiva uma tarefa guardada (decisão tomada na revisão semanal). */
  async archive(taskId: string, day: string) {
    this.assertDay(day);
    const updated = await this.tasks.update(taskId, { shelf: 'archived', shelvedDay: day });
    if (!updated) throw new NotFoundException('Tarefa não encontrada');
    return { taskId };
  }
}
