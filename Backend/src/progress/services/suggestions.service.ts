import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CharacterService } from '../../gamification/services/character.service';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import { SettingsService } from '../../settings/settings.service';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { ChecklistOperationsService } from '../../tasks/services/intelligence';
import { TasksCompletionService } from '../../tasks/services/workflow';
import type { ProgressSource } from '../rules/progress-sources';
import {
  SUGGESTION_TUNING,
  clampConfidence,
  expiredBefore,
  validRange,
  type SuggestionKind,
  type SuggestionStatus,
} from '../rules/suggestion.util';
import { ProgressSuggestion } from '../schemas/progress-suggestion.schema';

interface ProposalBase {
  source: ProgressSource;
  evidenceKey: string;
  taskId: string;
  confidence: number;
  reason: string;
}

export type Proposal = ProposalBase &
  (
    | { kind: 'session'; startedAt: Date; endedAt: Date }
    | { kind: 'step'; step: string; occurredAt: Date }
    | { kind: 'task'; occurredAt: Date }
  );

export interface SuggestionView {
  id: string;
  kind: SuggestionKind;
  source: ProgressSource;
  task: { id: string; name: string };
  dayKey: string;
  step: string | null;
  startedAt: string | null;
  endedAt: string | null;
  /** Só em `session`: quanto entraria agora, já sem o que foi registrado nesse horário. */
  minutes: number | null;
  confidence: number;
  reason: string;
}

export interface AcceptEdit {
  taskId?: string;
  startedAt?: string;
  endedAt?: string;
}

const isOpen = (task: TaskRecord | null): task is TaskRecord => task !== null && !task.isConcluded;

/** Concluir vem depois do tempo e dos passos: numa tarefa concluída eles não entram mais. */
const concludesLast = (kind: SuggestionKind | undefined): number => (kind === 'task' ? 1 : 0);

/** O passo ainda aberto com este texto; -1 quando já foi feito, mudou de nome ou é só texto. */
const openStepIndex = (task: TaskRecord, step: string | null): number =>
  (task.checklist ?? []).findIndex(
    (entry) => typeof entry !== 'string' && !entry.completed && entry.item === step,
  );

/**
 * Sugestões de progresso (Fase 15A, ADR-024). As fontes propõem, a pessoa responde, e aceitar passa pelos serviços de
 * tarefas e do pomodoro: este módulo não grava nas coleções deles.
 */
@Injectable()
export class SuggestionsService {
  /** Uma resposta por vez por pessoa: duas sessões aceitas juntas não podem contar o mesmo tempo. */
  private readonly queues = new Map<string, Promise<unknown>>();

  constructor(
    @InjectModel(ProgressSuggestion.name) private readonly model: Model<ProgressSuggestion>,
    private readonly settings: SettingsService,
    private readonly tasks: TaskRepository,
    private readonly completion: TasksCompletionService,
    private readonly checklist: ChecklistOperationsService,
    private readonly pomodoro: PomodoroService,
    private readonly character: CharacterService,
  ) {}

  /** Guarda uma sugestão. Devolve `false` quando não há o que perguntar: fonte desligada, repetida ou já registrada. */
  async propose(userId: string, input: Proposal, now: Date = new Date()): Promise<boolean> {
    if (!(await this.sourceOn(userId, input.source))) return false;
    const task = await this.tasks.findById(input.taskId);
    if (!isOpen(task)) return false;

    if (input.kind === 'session') {
      if (!validRange(input.startedAt, input.endedAt, now)) return false;
      const free = await this.pomodoro.freeMinutes(userId, input.startedAt, input.endedAt);
      if (free < SUGGESTION_TUNING.minSessionMinutes) return false;
    } else if (input.kind === 'step' && openStepIndex(task, input.step) < 0) {
      return false;
    }
    // o mesmo passo (ou conclusão) já espera resposta por outra evidência
    if (input.kind !== 'session') {
      const step = input.kind === 'step' ? input.step : null;
      const waiting = {
        userId,
        taskId: input.taskId,
        kind: input.kind,
        step,
        status: 'pending' as const,
      };
      if (await this.model.exists(waiting)) return false;
    }

    const at = input.kind === 'session' ? input.startedAt : input.occurredAt;
    const { upsertedCount } = await this.model.updateOne(
      { userId, evidenceKey: input.evidenceKey },
      {
        $setOnInsert: {
          kind: input.kind,
          source: input.source,
          taskId: input.taskId,
          dayKey: localDayKey(at, await this.character.tzOf(userId)),
          startedAt: input.kind === 'session' ? input.startedAt : null,
          endedAt: input.kind === 'session' ? input.endedAt : null,
          step: input.kind === 'step' ? input.step : null,
          confidence: clampConfidence(input.confidence),
          reason: input.reason.trim().slice(0, SUGGESTION_TUNING.maxReason),
          status: 'pending',
        },
      },
      { upsert: true, setDefaultsOnInsert: true },
    );
    return upsertedCount > 0;
  }

  /**
   * Uma sessão que ainda pode crescer: enquanto a sugestão espera, o fim dela avança. O que a pessoa já respondeu fica
   * como está, e só o tempo depois disso vira outra pergunta.
   */
  async proposeGrowing(
    userId: string,
    input: Omit<Extract<Proposal, { kind: 'session' }>, 'evidenceKey'>,
    now: Date = new Date(),
  ): Promise<boolean> {
    if (!(await this.sourceOn(userId, input.source))) return false;
    const rows = await this.model
      .find({
        userId,
        source: input.source,
        kind: 'session',
        $and: [
          { $or: [{ taskId: input.taskId }, { 'proposed.taskId': input.taskId }] },
          {
            $or: [
              { startedAt: { $lt: input.endedAt }, endedAt: { $gt: input.startedAt } },
              {
                'proposed.startedAt': { $lt: input.endedAt },
                'proposed.endedAt': { $gt: input.startedAt },
              },
            ],
          },
        ],
      })
      .lean();
    const answeredUntil = Math.max(
      input.startedAt.getTime(),
      ...rows
        .filter((row) => row.status !== 'pending')
        .flatMap((row) => [row.endedAt, row.proposed?.endedAt].map((at) => at?.getTime() ?? 0)),
    );
    const startedAt = new Date(answeredUntil);
    if (!validRange(startedAt, input.endedAt, now)) return false;

    const waiting = rows.find((row) => row.status === 'pending');
    if (waiting) {
      const { modifiedCount } = await this.model.updateOne(
        { _id: waiting._id, status: 'pending', endedAt: { $lt: input.endedAt } },
        { $set: { endedAt: input.endedAt, reason: input.reason } },
      );
      return modifiedCount > 0;
    }
    const evidenceKey = `${input.source}:time:${input.taskId}:${startedAt.toISOString()}`;
    return this.propose(userId, { ...input, startedAt, evidenceKey }, now);
  }

  /** O que espera resposta até este dia. O que perdeu o sentido (tarefa concluída, tempo já registrado) sai sozinho. */
  async pending(userId: string, day: string, now: Date = new Date()): Promise<SuggestionView[]> {
    await this.model.updateMany(
      { userId, status: 'pending', createdAt: { $lt: expiredBefore(now) } },
      { $set: { status: 'expired' } },
    );
    const rows = await this.model
      .find({ userId, status: 'pending', dayKey: { $lte: String(day) } })
      .sort({ dayKey: 1, startedAt: 1, _id: 1 })
      .lean();
    if (!rows.length) return [];

    const found = await this.tasks.find({ ids: [...new Set(rows.map((r) => r.taskId))] });
    const byId = new Map(found.map((task) => [task.id, task]));
    const views: SuggestionView[] = [];
    const stale: string[] = [];
    for (const row of rows) {
      const task = byId.get(row.taskId) ?? null;
      const minutes =
        row.kind === 'session' && row.startedAt && row.endedAt
          ? await this.pomodoro.freeMinutes(userId, row.startedAt, row.endedAt)
          : null;
      const gone =
        !isOpen(task) || minutes === 0 || (row.kind === 'step' && openStepIndex(task, row.step) < 0);
      if (gone) {
        stale.push(String(row._id));
        continue;
      }
      views.push({
        id: String(row._id),
        kind: row.kind,
        source: row.source,
        task: { id: task.id, name: task.name },
        dayKey: row.dayKey,
        step: row.step,
        startedAt: row.startedAt?.toISOString() ?? null,
        endedAt: row.endedAt?.toISOString() ?? null,
        minutes,
        confidence: row.confidence,
        reason: row.reason,
      });
    }
    if (stale.length) {
      await this.model.updateMany(
        { _id: { $in: stale }, status: 'pending' },
        { $set: { status: 'expired' } },
      );
    }
    return views.sort((a, b) => concludesLast(a.kind) - concludesLast(b.kind));
  }

  accept(
    userId: string,
    id: string,
    edit: AcceptEdit = {},
    now: Date = new Date(),
  ): Promise<{ accepted: true }> {
    return this.enqueue(userId, () => this.acceptOne(userId, id, edit, now));
  }

  /** Aceita uma por uma: a que não dá mais para aceitar volta em `failed` e não impede as outras. */
  async acceptMany(
    userId: string,
    ids: string[],
    now: Date = new Date(),
  ): Promise<{ accepted: string[]; failed: string[] }> {
    const accepted: string[] = [];
    const failed: string[] = [];
    const rows = await this.model
      .find({ _id: { $in: ids }, userId })
      .select('kind')
      .lean();
    const kinds = new Map(rows.map((row) => [String(row._id), row.kind]));
    const ordered = [...new Set(ids)].sort(
      (a, b) => concludesLast(kinds.get(a)) - concludesLast(kinds.get(b)),
    );
    for (const id of ordered) {
      try {
        await this.accept(userId, id, {}, now);
        accepted.push(id);
      } catch {
        failed.push(id);
      }
    }
    return { accepted, failed };
  }

  async discard(userId: string, id: string, now: Date = new Date()): Promise<{ discarded: true }> {
    const done = await this.model.findOneAndUpdate(
      { _id: id, userId, status: 'pending' },
      { $set: { status: 'discarded', answeredAt: now } },
    );
    if (!done) throw new NotFoundException('Esta sugestão já foi respondida ou expirou.');
    return { discarded: true };
  }

  /**
   * O começo de uma sessão estimada, sem voltar ao que a mesma fonte já propôs: um envio a cada commit não pergunta
   * duas vezes pelo mesmo tempo, nem depois de descartado.
   */
  async afterLastSession(
    userId: string,
    source: ProgressSource,
    startedAt: Date,
    endedAt: Date,
  ): Promise<Date> {
    const last = await this.model
      .findOne({
        userId,
        source,
        kind: 'session',
        startedAt: { $lt: endedAt },
        endedAt: { $gt: startedAt },
      })
      .sort({ endedAt: -1 })
      .lean();
    return last?.endedAt ?? startedAt;
  }

  /** A resposta que a sugestão desta evidência teve; `null` se ela nunca foi feita. */
  async statusOf(userId: string, evidenceKey: string): Promise<SuggestionStatus | null> {
    const row = await this.model.findOne({ userId, evidenceKey }).select('status').lean();
    return row?.status ?? null;
  }

  /** Quando as fontes que observam o trabalho viram esta tarefa no horário. O que a pessoa descartou não conta. */
  async seenOn(
    userId: string,
    taskId: string,
    startedAt: Date,
    endedAt: Date,
  ): Promise<Array<{ startedAt: Date; endedAt: Date }>> {
    const rows = await this.model
      .find({
        userId,
        taskId,
        kind: 'session',
        source: { $ne: 'calendar' },
        status: { $ne: 'discarded' },
        startedAt: { $lt: endedAt },
        endedAt: { $gt: startedAt },
      })
      .select({ startedAt: 1, endedAt: 1 })
      .lean();
    return rows.flatMap((row) =>
      row.startedAt && row.endedAt ? [{ startedAt: row.startedAt, endedAt: row.endedAt }] : [],
    );
  }

  async sourceOn(userId: string, source: ProgressSource): Promise<boolean> {
    return (await this.settings.getSettings(userId)).progressSources?.[source] === true;
  }

  private enqueue<T>(userId: string, job: () => Promise<T>): Promise<T> {
    const run = (this.queues.get(userId) ?? Promise.resolve()).then(job, job);
    const settled = run.catch(() => undefined);
    this.queues.set(userId, settled);
    void settled.then(() => {
      if (this.queues.get(userId) === settled) this.queues.delete(userId);
    });
    return run;
  }

  private async acceptOne(
    userId: string,
    id: string,
    edit: AcceptEdit,
    now: Date,
  ): Promise<{ accepted: true }> {
    const row = await this.model.findOne({ _id: id, userId, status: 'pending' }).lean();
    if (!row) throw new NotFoundException('Esta sugestão já foi respondida ou expirou.');

    const session = this.sessionOf(row, edit, now);
    const taskId = (session && edit.taskId) || row.taskId;
    const task = await this.tasks.findById(taskId);
    if (!isOpen(task)) throw new ConflictException('A tarefa não existe mais ou já foi concluída.');
    const edited =
      session !== null &&
      (taskId !== row.taskId ||
        session.startedAt.getTime() !== row.startedAt?.getTime() ||
        session.endedAt.getTime() !== row.endedAt?.getTime());

    // marca antes de aplicar: um segundo toque não aplica de novo
    const claimed = await this.model.findOneAndUpdate(
      { _id: row._id, status: 'pending' },
      {
        $set: {
          status: edited ? 'edited' : 'accepted',
          answeredAt: now,
          ...(edited
            ? {
                taskId,
                ...session,
                proposed: { taskId: row.taskId, startedAt: row.startedAt, endedAt: row.endedAt },
              }
            : {}),
        },
      },
    );
    if (!claimed) throw new NotFoundException('Esta sugestão já foi respondida ou expirou.');

    try {
      if (session) await this.applySession(userId, taskId, session);
      else if (row.kind === 'step') await this.applyStep(task, row.step);
      else await this.completion.markAsConcluded(taskId);
    } catch (error) {
      await this.model.updateOne(
        { _id: row._id },
        {
          $set: {
            status: 'pending',
            answeredAt: null,
            taskId: row.taskId,
            startedAt: row.startedAt,
            endedAt: row.endedAt,
            proposed: null,
          },
        },
      );
      throw error;
    }
    return { accepted: true };
  }

  /** O horário que vai ser registrado, com o ajuste da pessoa; `null` quando a sugestão não é de tempo. */
  private sessionOf(
    row: Pick<ProgressSuggestion, 'kind' | 'startedAt' | 'endedAt'>,
    edit: AcceptEdit,
    now: Date,
  ): { startedAt: Date; endedAt: Date } | null {
    if (row.kind !== 'session') return null;
    const startedAt = edit.startedAt ? new Date(edit.startedAt) : row.startedAt;
    const endedAt = edit.endedAt ? new Date(edit.endedAt) : row.endedAt;
    if (!startedAt || !endedAt || !validRange(startedAt, endedAt, now)) {
      throw new BadRequestException('O horário precisa ter começo antes do fim e já ter passado.');
    }
    return { startedAt, endedAt };
  }

  private async applySession(
    userId: string,
    taskId: string,
    range: { startedAt: Date; endedAt: Date },
  ): Promise<void> {
    const seconds = await this.pomodoro.recordTracked(userId, { taskId, ...range });
    if (!seconds) throw new ConflictException('Esse horário já está registrado em outra sessão.');
    const focusMin = (await this.settings.getSettings(userId)).pomodoroFocusMin || 25;
    const units = Math.round(seconds / 60 / focusMin);
    for (let i = 0; i < units; i += 1) await this.completion.incrementPomodorosDid(taskId);
  }

  private async applyStep(task: TaskRecord, step: string | null): Promise<void> {
    const itemIndex = openStepIndex(task, step);
    if (itemIndex < 0) throw new ConflictException('Este passo já foi feito ou mudou.');
    await this.checklist.updateChecklistItem({
      taskId: task.id,
      itemIndex: String(itemIndex),
      completed: true,
    });
  }
}
