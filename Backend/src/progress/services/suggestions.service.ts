import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CharacterService } from '../../gamification/services/character.service';
import { localDayKey } from '../../gamification/rules/game-days.util';
import { PomodoroService } from '../../pomodoro/pomodoro.service';
import { SettingsService } from '../../settings/settings.service';
import { AppChangesService } from '../../shared/app-changes/app-changes.service';
import { durationText } from '../../shared/text/labels';
import type { TaskRecord } from '../../tasks/domain/task.types';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { ChecklistOperationsService } from '../../tasks/services/intelligence';
import { TasksCompletionService } from '../../tasks/services/workflow';
import { fuse, fusedConfidence, fusedRange, fusedReason, type FusableRow } from '../rules/fusion.util';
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
import { ProgressLearningService } from './progress-learning.service';

interface ProposalBase {
  source: ProgressSource;
  evidenceKey: string;
  taskId: string;
  confidence: number;
  reason: string;
}

export type Proposal = ProposalBase &
  (
    | {
        kind: 'session';
        startedAt: Date;
        endedAt: Date;
        /** Só quando o começo é estimado: desde quando há evidência de fato. */
        observedFrom?: Date;
      }
    | { kind: 'step'; step: string; occurredAt: Date }
    | { kind: 'task'; occurredAt: Date }
  );

export interface SuggestionView {
  id: string;
  /** Todas as que viram o mesmo trabalho, com a primeira sendo `id`. Respondem juntas. */
  ids: string[];
  kind: SuggestionKind;
  source: ProgressSource;
  sources: ProgressSource[];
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

/** O que uma regra registrou sozinha. */
export type AutomaticView = Pick<
  SuggestionView,
  'id' | 'kind' | 'task' | 'dayKey' | 'step' | 'startedAt' | 'endedAt' | 'minutes'
>;

/** Mudou o que uma regra pode registrar? Suba: o registro de mudanças guarda qual versão decidiu. */
const RULE_VERSION = 1;
const changeKey = (id: string) => `auto-progress:${id}`;

const ANSWERED = 'Esta sugestão já foi respondida ou expirou.';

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
export class SuggestionsService implements OnModuleInit {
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
    private readonly learning: ProgressLearningService,
    private readonly changes: AppChangesService,
  ) {}

  onModuleInit(): void {
    this.changes.register('auto-progress', {
      days: SUGGESTION_TUNING.expireDays,
      undo: async (userId, { id }, now) => {
        await this.undo(userId, String(id), now);
      },
    });
  }

  /** Guarda uma sugestão. Devolve `false` quando não há o que perguntar: fonte desligada, repetida ou já registrada. */
  async propose(userId: string, input: Proposal, now: Date = new Date()): Promise<boolean> {
    if (!(await this.sourceOn(userId, input.source))) return false;
    const task = await this.tasks.findById(input.taskId);
    if (!isOpen(task)) return false;
    const { muted, trust } = await this.learning.judge(userId, input.taskId, input.source, input.kind);
    if (muted) return false;

    let shiftMinutes = 0;
    if (input.kind === 'session') {
      const learned = await this.withLearnedStart(userId, input);
      shiftMinutes = learned.shiftMinutes;
      input = { ...input, startedAt: learned.startedAt };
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
          observedFrom: (input.kind === 'session' && input.observedFrom) || null,
          shiftMinutes,
          confidence: clampConfidence(input.confidence * trust),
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
  async pending(
    userId: string,
    day: string,
    now: Date = new Date(),
    onlyTask?: string,
  ): Promise<SuggestionView[]> {
    await this.model.updateMany(
      { userId, status: 'pending', createdAt: { $lt: expiredBefore(now) } },
      { $set: { status: 'expired' } },
    );
    const rows = await this.model
      .find({
        userId,
        status: 'pending',
        dayKey: { $lte: String(day) },
        ...(onlyTask ? { taskId: String(onlyTask) } : {}),
      })
      .sort({ dayKey: 1, startedAt: 1, _id: 1 })
      .lean();
    if (!rows.length) return [];

    const found = await this.tasks.find({ ids: [...new Set(rows.map((r) => r.taskId))] });
    const byId = new Map(found.map((task) => [task.id, task]));
    const views: SuggestionView[] = [];
    const stale: string[] = [];
    for (const group of fuse(rows)) {
      const [row] = group;
      const ids = group.map((member) => String(member._id));
      const task = byId.get(row.taskId) ?? null;
      const range = row.kind === 'session' ? fusedRange(group) : null;
      const minutes = range
        ? await this.pomodoro.freeMinutes(userId, range.startedAt, range.endedAt)
        : null;
      const gone =
        !isOpen(task) || minutes === 0 || (row.kind === 'step' && openStepIndex(task, row.step) < 0);
      if (gone) {
        stale.push(...ids);
        continue;
      }
      views.push({
        id: ids[0],
        ids,
        kind: row.kind,
        source: row.source,
        sources: [...new Set(group.map((member) => member.source))],
        task: { id: task.id, name: task.name },
        dayKey: row.dayKey,
        step: row.step,
        startedAt: range?.startedAt.toISOString() ?? null,
        endedAt: range?.endedAt.toISOString() ?? null,
        minutes,
        confidence: fusedConfidence(group),
        reason: fusedReason(group),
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

  /** O que espera resposta nestas tarefas, já juntado por trabalho. */
  async waitingGroups(
    userId: string,
    taskIds: string[],
  ): Promise<Array<Array<FusableRow & { id: string }>>> {
    const rows = await this.model
      .find({ userId, status: 'pending', taskId: { $in: taskIds } })
      .sort({ startedAt: 1, _id: 1 })
      .lean();
    return fuse(rows.map((row) => ({ ...row, id: String(row._id) })));
  }

  /** `ids`: a sugestão e as outras que viram o mesmo trabalho. `auto`: quem aceitou foi uma regra ligada pela pessoa. */
  accept(
    userId: string,
    ids: string[],
    edit: AcceptEdit = {},
    now: Date = new Date(),
    auto = false,
  ): Promise<{ accepted: true }> {
    return this.enqueue(userId, () => this.acceptGroup(userId, ids, edit, now, auto));
  }

  /** Aceita uma por uma: a que não dá mais para aceitar volta em `failed` e não impede as outras. */
  async acceptMany(
    userId: string,
    ids: string[],
    now: Date = new Date(),
  ): Promise<{ accepted: string[]; failed: string[] }> {
    const rows = await this.model
      .find({ _id: { $in: ids }, userId })
      .sort({ startedAt: 1, _id: 1 })
      .lean();
    const known = new Set(rows.map((row) => String(row._id)));
    const accepted: string[] = [];
    const failed = [...new Set(ids)].filter((id) => !known.has(id));
    const groups = fuse(rows).sort((a, b) => concludesLast(a[0].kind) - concludesLast(b[0].kind));
    for (const group of groups) {
      const members = group.map((row) => String(row._id));
      try {
        await this.accept(userId, members, {}, now);
        accepted.push(...members);
      } catch {
        failed.push(...members);
      }
    }
    return { accepted, failed };
  }

  async discard(userId: string, ids: string[], now: Date = new Date()): Promise<{ discarded: true }> {
    const { modifiedCount } = await this.model.updateMany(
      { _id: { $in: ids }, userId, status: 'pending' },
      { $set: { status: 'discarded', answeredAt: now } },
    );
    if (!modifiedCount) throw new NotFoundException(ANSWERED);
    return { discarded: true };
  }

  /** O que as regras registraram neste dia ou nas últimas 24 horas, para a pessoa ver e poder desfazer. */
  async automatic(userId: string, day: string, now: Date = new Date()): Promise<AutomaticView[]> {
    const rows = await this.model
      .find({
        userId,
        auto: true,
        fusedInto: null,
        status: 'accepted',
        $or: [
          { dayKey: String(day), answeredAt: { $gte: expiredBefore(now) } },
          { answeredAt: { $gte: new Date(now.getTime() - 86_400_000) } },
        ],
      })
      .sort({ answeredAt: 1, _id: 1 })
      .lean();
    if (!rows.length) return [];
    const names = new Map(
      (await this.tasks.find({ ids: [...new Set(rows.map((r) => r.taskId))] })).map((task) => [
        task.id,
        task.name,
      ]),
    );
    return rows.flatMap((row) => {
      const name = names.get(row.taskId);
      if (name === undefined) return [];
      return [
        {
          id: String(row._id),
          kind: row.kind,
          task: { id: row.taskId, name },
          dayKey: row.dayKey,
          step: row.step,
          startedAt: row.startedAt?.toISOString() ?? null,
          endedAt: row.endedAt?.toISOString() ?? null,
          minutes: row.applied?.minutes ?? null,
        },
      ];
    });
  }

  /** Desfaz o que uma regra registrou. Conta como recusa: três seguidas, e a fonte para de sugerir nesta tarefa. */
  undo(userId: string, id: string, now: Date = new Date()): Promise<{ undone: true }> {
    return this.enqueue(userId, async () => {
      const row = await this.model
        .findOneAndUpdate(
          {
            _id: id,
            userId,
            auto: true,
            fusedInto: null,
            status: 'accepted',
            answeredAt: { $gte: expiredBefore(now) },
          },
          { $set: { status: 'discarded', answeredAt: now } },
        )
        .lean();
      if (!row) throw new NotFoundException('Este registro já foi desfeito ou é antigo demais.');
      await this.model.updateMany(
        { userId, fusedInto: String(row._id) },
        { $set: { status: 'discarded', answeredAt: now } },
      );
      if (row.kind === 'step') {
        const task = await this.tasks.findById(row.taskId);
        if (isOpen(task)) await this.markStep(task, row.step, false);
      } else if (row.applied) {
        await this.pomodoro.removeTracked(userId, row.applied.sessionIds);
        await this.completion.removePomodorosDid(row.taskId, row.applied.pomodoros);
      }
      await this.changes.markUndone(userId, changeKey(id), now);
      return { undone: true as const };
    });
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

  private async acceptGroup(
    userId: string,
    ids: string[],
    edit: AcceptEdit,
    now: Date,
    auto: boolean,
  ): Promise<{ accepted: true }> {
    const rows = await this.model
      .find({ _id: { $in: ids }, userId, status: 'pending' })
      .sort({ startedAt: 1, _id: 1 })
      .lean();
    if (!rows.length) throw new NotFoundException(ANSWERED);
    if (fuse(rows).length !== 1) {
      throw new ConflictException('Estas sugestões não são mais do mesmo trabalho.');
    }

    const [row] = rows;
    const proposed = row.kind === 'session' ? fusedRange(rows) : null;
    const session = proposed && this.sessionOf(proposed, edit, now);
    const taskId = (session && edit.taskId) || row.taskId;
    const task = await this.tasks.findById(taskId);
    if (!isOpen(task)) throw new ConflictException('A tarefa não existe mais ou já foi concluída.');
    const edited =
      session !== null &&
      (taskId !== row.taskId ||
        session.startedAt.getTime() !== proposed?.startedAt.getTime() ||
        session.endedAt.getTime() !== proposed?.endedAt.getTime());

    // marca antes de aplicar: um segundo toque não aplica de novo
    const leadId = String(row._id);
    await this.model.bulkWrite(
      rows.map((member) => ({
        updateOne: {
          filter: { _id: member._id, status: 'pending' as const },
          update: {
            $set: {
              status: edited ? ('edited' as const) : ('accepted' as const),
              answeredAt: now,
              auto,
              fusedInto: member === row ? null : leadId,
              ...(edited
                ? {
                    taskId,
                    ...session,
                    proposed: {
                      taskId: member.taskId,
                      startedAt: member.startedAt,
                      endedAt: member.endedAt,
                    },
                  }
                : {}),
            },
          },
        },
      })),
    );

    let minutes = 0;
    try {
      if (session) {
        const applied = await this.applySession(userId, taskId, session);
        await this.model.updateOne({ _id: row._id }, { $set: { applied } });
        minutes = applied.minutes;
      } else if (row.kind === 'step') {
        if (!(await this.markStep(task, row.step, true))) {
          throw new ConflictException('Este passo já foi feito ou mudou.');
        }
      } else await this.completion.markAsConcluded(taskId);
    } catch (error) {
      await this.model.bulkWrite(
        rows.map((member) => ({
          updateOne: {
            filter: { _id: member._id },
            update: {
              $set: {
                status: 'pending' as const,
                answeredAt: null,
                auto: false,
                fusedInto: null,
                taskId: member.taskId,
                startedAt: member.startedAt,
                endedAt: member.endedAt,
                proposed: null,
              },
            },
          },
        })),
      );
      throw error;
    }
    if (auto) {
      await this.changes.record(
        userId,
        {
          source: 'auto-progress',
          key: changeKey(leadId),
          title: session
            ? `${durationText(minutes)} em “${task.name}”`
            : `Passo “${row.step}” feito em “${task.name}”`,
          reason: `Regra automática ligada por você. ${fusedReason(rows)}`,
          version: RULE_VERSION,
          basis: {
            sources: [...new Set(rows.map(({ source }) => source))],
            confidence: fusedConfidence(rows),
          },
          data: { id: leadId },
        },
        now,
      );
    }
    return { accepted: true };
  }

  /** O horário que vai ser registrado, com o ajuste da pessoa. */
  private sessionOf(
    range: { startedAt: Date; endedAt: Date },
    edit: AcceptEdit,
    now: Date,
  ): { startedAt: Date; endedAt: Date } {
    const startedAt = edit.startedAt ? new Date(edit.startedAt) : range.startedAt;
    const endedAt = edit.endedAt ? new Date(edit.endedAt) : range.endedAt;
    if (!validRange(startedAt, endedAt, now)) {
      throw new BadRequestException('O horário precisa ter começo antes do fim e já ter passado.');
    }
    return { startedAt, endedAt };
  }

  /** O começo estimado, movido pelo que a pessoa costuma ajustar, sem entrar no que a fonte já propôs. */
  private async withLearnedStart(
    userId: string,
    input: Extract<Proposal, { kind: 'session' }>,
  ): Promise<{ startedAt: Date; shiftMinutes: number }> {
    const { startedAt, endedAt, observedFrom } = input;
    const shift = await this.learning.startShift(userId, input.source);
    const none = { startedAt, shiftMinutes: 0 };
    if (!shift || !(endedAt > startedAt)) return none;
    const latest = Math.max(
      startedAt.getTime(),
      Math.min(
        observedFrom?.getTime() ?? Infinity,
        endedAt.getTime() - SUGGESTION_TUNING.minSessionMinutes * 60_000,
      ),
    );
    let moved = new Date(Math.min(latest, startedAt.getTime() + shift * 60_000));
    if (moved < startedAt) {
      const last = await this.afterLastSession(userId, input.source, moved, startedAt);
      moved = last < startedAt ? last : startedAt;
    }
    const shiftMinutes = Math.round((moved.getTime() - startedAt.getTime()) / 60_000);
    return shiftMinutes ? { startedAt: moved, shiftMinutes } : none;
  }

  private async applySession(
    userId: string,
    taskId: string,
    range: { startedAt: Date; endedAt: Date },
  ): Promise<{ sessionIds: string[]; pomodoros: number; minutes: number }> {
    const { seconds, sessionIds } = await this.pomodoro.recordTracked(userId, { taskId, ...range });
    if (!seconds) throw new ConflictException('Esse horário já está registrado em outra sessão.');
    const focusMin = (await this.settings.getSettings(userId)).pomodoroFocusMin || 25;
    const pomodoros = Math.round(seconds / 60 / focusMin);
    for (let i = 0; i < pomodoros; i += 1) await this.completion.incrementPomodorosDid(taskId);
    return { sessionIds, pomodoros, minutes: Math.round(seconds / 60) };
  }

  /** Marca ou desmarca o passo com este texto; `false` quando ele não está mais lá. */
  private async markStep(task: TaskRecord, step: string | null, done: boolean): Promise<boolean> {
    const itemIndex = (task.checklist ?? []).findIndex(
      (entry) => typeof entry !== 'string' && Boolean(entry.completed) !== done && entry.item === step,
    );
    if (itemIndex < 0) return false;
    await this.checklist.updateChecklistItem({
      taskId: task.id,
      itemIndex: String(itemIndex),
      completed: done,
    });
    return true;
  }
}
