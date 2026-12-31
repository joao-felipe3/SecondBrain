import {
  BadRequestException,
  GoneException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { createHash, randomBytes } from 'node:crypto';
import { Model } from 'mongoose';
import { runsBackgroundWork } from '../config/env';
import { localDayKey, normalizeTzOffset } from '../gamification/rules/game-days.util';
import { GameLedgerService } from '../gamification/services/game-ledger.service';
import { PushService, type PushPayload } from '../notifications-push/push.service';
import { AbsenceCalendar } from '../shared/absence/absence-calendar.service';
import { JobPostponed, JobQueue } from '../shared/jobs/job-queue.service';
import type { TaskRecord } from '../tasks/domain/task.types';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { TasksCompletionService } from '../tasks/services/workflow';
import { EffortService } from '../gamification/services/effort.service';
import { ReminderKey } from './reminder-key.schema';
import { DAY_MS, dueHabitReminder, reminderTitle } from './reminder.util';
import type { ReminderAction } from './reminders.dto';

export const REMINDER_JOB = 'task-reminder';
export const SNOOZE_MS = 60 * 60_000;
const CHECK_EVERY_MS = 15_000;
/** Sem conseguir falar com o serviço de avisos por este tempo, desiste: a tela mostra quando abrir. */
const GIVE_UP_MS = 60 * 60_000;
const KEY_DAYS = 7;

const hashOf = (key: string) => createHash('sha256').update(key).digest('hex');
const isStored = ({ shelf }: TaskRecord) => Boolean(shelf) && shelf !== 'waiting';

/**
 * Lembrete com data e hora (Fase 17B, item 1). De tempos em tempos, procura as tarefas cuja hora chegou e põe cada aviso
 * na fila, que o entrega uma vez, mesmo com o servidor caindo no meio. Como a tarefa é relida na hora, mudar, concluir,
 * apagar ou guardar a tarefa já cancela o aviso.
 */
@Injectable()
export class RemindersService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RemindersService.name);
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(
    private readonly tasks: TaskRepository,
    private readonly completion: TasksCompletionService,
    private readonly effort: EffortService,
    private readonly push: PushService,
    private readonly queue: JobQueue,
    private readonly ledger: GameLedgerService,
    private readonly absences: AbsenceCalendar,
    @InjectModel(ReminderKey.name) private readonly keys: Model<ReminderKey>,
  ) {}

  onModuleInit(): void {
    this.queue.register(REMINDER_JOB, ({ taskId, at }) =>
      this.deliver(String(taskId), new Date(String(at))),
    );
    if (!runsBackgroundWork()) return;
    this.timer = setInterval(() => {
      void this.sweep().catch((error: unknown) => {
        this.logger.warn(`Lembretes: ${error instanceof Error ? error.message : String(error)}`);
      });
    }, CHECK_EVERY_MS);
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  /** Põe na fila o que já deu a hora. Devolve quantos. */
  async sweep(now: Date = new Date()): Promise<number> {
    await this.markHabits(now);
    const due = await this.tasks.find({ reminderDue: now, concluded: false });
    for (const { id, reminder } of due) {
      const { at } = reminder!;
      await this.queue.add(
        REMINDER_JOB,
        `${id}:${at.getTime()}`,
        { taskId: id, at: at.toISOString() },
        at,
      );
    }
    if (due.length) this.queue.wake();
    return due.length;
  }

  /** O hábito guarda só a hora; quando ela chega, a ocorrência do dia ganha o aviso, menos numa ausência. */
  private async markHabits(now: Date): Promise<void> {
    const habits = await this.tasks.find({ ownReminder: true, concluded: false, shelved: false });
    const offsets = new Map<string, number>();
    for (const habit of habits) {
      if (!offsets.has(habit.userId)) offsets.set(habit.userId, await this.offsetOf(habit.userId));
      const offset = offsets.get(habit.userId)!;
      const at = dueHabitReminder(habit, now, offset);
      const isAway = async () => (await this.absences.away(habit.userId)).has(localDayKey(now, offset));
      if (at && !(await isAway())) await this.tasks.update(habit.id, { reminder: { at } });
    }
  }

  async deliver(taskId: string, at: Date, now: Date = new Date()): Promise<void> {
    const task = await this.tasks.findById(taskId);
    if (!task?.reminder || task.reminder.at.getTime() !== at.getTime()) return;
    if (task.reminder.firedAt || task.isConcluded) return;
    // só mexe no aviso que leu: a pessoa pode remarcá-lo enquanto este sai
    const mine = { ids: [taskId], reminderAt: at };
    if (isStored(task)) {
      await this.tasks.updateMany(mine, { reminder: null });
      return;
    }

    const key = randomBytes(32).toString('base64url');
    const hash = hashOf(key);
    await this.keys.create({
      hash,
      taskId,
      at,
      expireAt: new Date(now.getTime() + KEY_DAYS * DAY_MS),
    });
    const { sent, reason, until } = await this.push.sendPush(
      task.userId,
      this.payloadOf(task, at, now, await this.offsetOf(task.userId), key),
      now,
      { chosenTime: true },
    );
    if (!sent) {
      await this.keys.deleteOne({ hash });
      // o tempo protegido só adia: o lembrete sai quando ele acabar
      if (until) throw new JobPostponed(until, reason);
      const mayWork = reason === 'unreachable' || reason === 'refused';
      if (mayWork && now.getTime() - at.getTime() < GIVE_UP_MS) {
        throw new Error(`O aviso não saiu: ${reason}`);
      }
    }
    await this.tasks.updateMany(mine, {
      reminder: { ...task.reminder, firedAt: now, ...(sent ? { sent: true } : {}) },
    });
  }

  /** Daqui a uma hora, a partir de agora. */
  async snooze(taskId: string, now: Date = new Date()): Promise<TaskRecord> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException('Esta tarefa não existe mais.');
    if (!task.reminder) throw new BadRequestException('Esta tarefa não tem lembrete.');
    if (task.isConcluded) throw new BadRequestException('Esta tarefa já foi concluída.');
    const { at, chosenAt = at } = task.reminder;
    const reminder = { at: new Date(now.getTime() + SNOOZE_MS), chosenAt };
    return (await this.tasks.update(taskId, { reminder })) ?? task;
  }

  /**
   * Um botão do aviso. A chave some ao ser usada, também quando a tarefa já mudou. Com `askEffort`, concluir devolve
   * a chave da nota de esforço quando vale perguntar, pelas mesmas regras do app.
   */
  async act(
    key: string,
    action: ReminderAction,
    now: Date = new Date(),
    askEffort = false,
  ): Promise<string | null> {
    const used = await this.keys
      .findOneAndDelete({ hash: hashOf(key), expireAt: { $gt: now }, use: null })
      .lean();
    const task = used && (await this.tasks.findById(used.taskId));
    if (!task || task.reminder?.at.getTime() !== used.at.getTime()) {
      throw new GoneException('Este aviso já foi respondido ou não vale mais.');
    }
    if (task.isConcluded) return null;
    if (action === 'snooze') {
      await this.snooze(task.id, now);
      return null;
    }
    await this.completion.markAsConcluded(task.id);
    return askEffort ? this.effortKeyFor(task, now) : null;
  }

  /** A nota de esforço dada no aviso. */
  async rate(key: string, rpe: number, now: Date = new Date()): Promise<void> {
    const used = await this.keys
      .findOneAndDelete({ hash: hashOf(key), expireAt: { $gt: now }, use: 'effort' })
      .lean();
    const task = used && (await this.tasks.findById(used.taskId));
    if (!task) throw new GoneException('Este aviso já foi respondido ou não vale mais.');
    await this.effort.answer(task.userId, task.id, rpe, now);
  }

  /** A conclusão é registrada por evento, um instante depois: espera um pouco por ela. */
  private async effortKeyFor(task: TaskRecord, now: Date): Promise<string | null> {
    for (let attempt = 0; attempt < 6; attempt++) {
      const { status } = await this.effort.ask(task.userId, task.id);
      if (status === 'skip') return null;
      if (status === 'ask') {
        const key = randomBytes(32).toString('base64url');
        await this.keys.create({
          hash: hashOf(key),
          taskId: task.id,
          at: now,
          expireAt: new Date(now.getTime() + DAY_MS),
          use: 'effort',
        });
        return key;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    return null;
  }

  /** O fuso do aparelho da pessoa, que o app guarda ao abrir. */
  private async offsetOf(userId: string): Promise<number> {
    return normalizeTzOffset((await this.ledger.getState(userId)).tzOffsetMinutes);
  }

  private payloadOf(task: TaskRecord, at: Date, now: Date, tz: number, key: string): PushPayload {
    return {
      title: reminderTitle(at, now, tz),
      body: task.name,
      tag: `reminder-${task.id}`,
      data: { url: `/tasks?taskId=${task.id}`, reminderKey: key, at: at.getTime() },
      discreet: { body: 'Você marcou um lembrete.' },
    };
  }
}
