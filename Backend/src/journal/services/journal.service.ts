import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { addDays, localDayKey } from '../../gamification/rules/game-days.util';
import { CharacterService } from '../../gamification/services/character.service';
import { EffortService } from '../../gamification/services/effort.service';
import {
  PomodoroSession,
  isRatable,
  type StoredSessionKind,
  type SwitchReason,
} from '../../pomodoro/pomodoro-session.schema';
import { SettingsService } from '../../settings/settings.service';
import { TaskRepository } from '../../tasks/repositories/task.repository';
import { JOURNAL_KINDS, JOURNAL_TUNING, dayBounds, isTimed, pausesOf } from '../rules/journal.util';
import { TaskHistoryService, type TaskMoment } from './task-history.service';

export interface JournalEntry {
  id: string;
  day: string;
  kind: StoredSessionKind;
  /** `false`: trabalho sem cronômetro, que a pessoa confirmou depois. */
  timed: boolean;
  /** `null` quando a sessão não tinha tarefa ou ela foi apagada. */
  task: { id: string; name: string } | null;
  startedAt: string;
  endedAt: string;
  minutes: number;
  completed: boolean;
  interruptions: number;
  switchReason: SwitchReason | null;
  /** Esforço da tarefa naquele dia (1 a 10), respondido ao concluir. */
  rpe: number | null;
  quality: number | null;
  /** O que a pessoa anotou ao terminar; `null` se não escreveu nada. */
  notes: { progress: string | null; nextStep: string | null; blocker: string | null } | null;
  /** Só sessões de 25 min ou mais recebem nota. */
  ratable: boolean;
}

function notesOf(debrief: PomodoroSession['debrief']): JournalEntry['notes'] {
  const { progress = null, nextStep = null, blocker = null } = debrief ?? {};
  return progress || nextStep || blocker ? { progress, nextStep, blocker } : null;
}

export interface JournalPage {
  from: string;
  to: string;
  entries: JournalEntry[];
  /** O último dia da página seguinte, pulando semanas vazias; `null` no começo do histórico. */
  next: string | null;
}

/** A história de uma tarefa num lugar só: a base da conversa ao terminar (Fase 15B, Fatia 2). */
export interface TaskStory {
  task: { id: string; name: string };
  createdAt: string | null;
  /** A primeira sessão ou a primeira vez em andamento, o que veio antes. */
  startedAt: string | null;
  concludedAt: string | null;
  plannedMinutes: number;
  minutes: number;
  sessions: number;
  /** Dias diferentes com trabalho nela. */
  days: number;
  interruptions: number;
  /** Sessões encerradas antes da hora. */
  stopped: number;
  pauses: { count: number; minutes: number };
  /** O total inclui adiamentos antigos, de antes de o app guardar a data. */
  postponeCount: number;
  postpones: Array<{ at: string; from: string | null; to: string | null }>;
}

/** Diário de treino (Fase 15, item 25). Só lê: quem grava as sessões é o Pomodoro. */
@Injectable()
export class JournalService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly sessions: Model<PomodoroSession>,
    private readonly tasks: TaskRepository,
    private readonly effort: EffortService,
    private readonly character: CharacterService,
    private readonly history: TaskHistoryService,
    private readonly settings: SettingsService,
  ) {}

  /** Uma semana do diário, da sessão mais nova para a mais antiga. */
  async page(userId: string, lastDay?: string, now: Date = new Date()): Promise<JournalPage> {
    const tz = await this.character.tzOf(userId);
    const to = lastDay ?? localDayKey(now, tz);
    const from = addDays(to, 1 - JOURNAL_TUNING.pageDays);
    const { start, end } = dayBounds(from, to, tz);
    const base = { userId: { $eq: userId }, kind: { $in: [...JOURNAL_KINDS] } };
    const [rows, older] = await Promise.all([
      this.sessions
        .find({ ...base, startedAt: { $gte: start, $lt: end } })
        .sort({ startedAt: -1, _id: -1 })
        .lean(),
      this.sessions
        .findOne({ ...base, startedAt: { $lt: start } })
        .sort({ startedAt: -1 })
        .select('startedAt')
        .lean(),
    ]);
    const taskIds = [...new Set(rows.flatMap((row) => row.taskId ?? []))];
    const [names, rpes] = await Promise.all([
      this.namesOf(taskIds),
      this.effort.effortByDay(userId, taskIds, from, to),
    ]);
    return {
      from,
      to,
      next: older ? localDayKey(older.startedAt, tz) : null,
      entries: rows.map((row) => {
        const day = localDayKey(row.startedAt, tz);
        const name = row.taskId ? names.get(row.taskId) : undefined;
        return {
          id: String(row._id),
          day,
          kind: row.kind,
          timed: isTimed(row.kind),
          task: row.taskId && name !== undefined ? { id: row.taskId, name } : null,
          startedAt: row.startedAt.toISOString(),
          endedAt: row.endedAt.toISOString(),
          minutes: Math.round(row.actualSeconds / 60),
          completed: row.completed,
          interruptions: row.interruptions?.length ?? 0,
          switchReason: row.switchReason ?? null,
          rpe: rpes.get(`${row.taskId}:${day}`)?.rpe ?? null,
          quality: row.quality ?? null,
          notes: notesOf(row.debrief),
          ratable: isRatable(row),
        };
      }),
    };
  }

  async story(userId: string, taskId: string): Promise<TaskStory> {
    const task = await this.tasks.findById(taskId);
    if (!task) throw new NotFoundException('Tarefa não encontrada.');
    const [tz, history, rows] = await Promise.all([
      this.character.tzOf(userId),
      this.history.of(userId, taskId),
      this.sessions
        .find({ userId: { $eq: userId }, taskId: { $eq: taskId }, kind: { $in: [...JOURNAL_KINDS] } })
        .sort({ startedAt: 1, _id: 1 })
        .lean(),
    ]);
    const worked = rows.map((row) => ({ ...row, day: localDayKey(row.startedAt, tz) }));
    const firstMove = history.moved.find((moment) => moment.to === 'doing');
    const starts = [rows[0]?.startedAt, firstMove?.at].flatMap((at) => at ?? []).map(Number);
    const iso = (at: unknown) => (at ? new Date(at as Date).toISOString() : null);
    return {
      task: { id: task.id, name: task.name },
      createdAt: iso(task.createdAt),
      startedAt: starts.length ? new Date(Math.min(...starts)).toISOString() : null,
      concludedAt: task.isConcluded
        ? iso(history.completed.at(-1)?.at ?? (await this.effort.doneAt(userId, taskId)))
        : null,
      plannedMinutes: await this.plannedMinutes(userId, task.pomodorosPlanned ?? 0),
      minutes: Math.round(rows.reduce((sum, row) => sum + row.actualSeconds, 0) / 60),
      sessions: rows.length,
      days: new Set(worked.map((row) => row.day)).size,
      interruptions: rows.reduce((sum, row) => sum + (row.interruptions?.length ?? 0), 0),
      stopped: rows.filter((row) => isTimed(row.kind) && !row.completed).length,
      pauses: pausesOf(worked),
      postponeCount: Math.max(task.postponeCount ?? 0, history.postponed.length),
      postpones: history.postponed.map((moment: TaskMoment) => ({
        at: moment.at.toISOString(),
        from: moment.from ?? null,
        to: moment.to ?? null,
      })),
    };
  }

  private async plannedMinutes(userId: string, pomodoros: number): Promise<number> {
    const { pomodoroFocusMin } = await this.settings.getSettings(userId);
    return Math.round(pomodoros * (pomodoroFocusMin || 25));
  }

  private async namesOf(ids: string[]): Promise<Map<string, string>> {
    if (!ids.length) return new Map();
    return new Map((await this.tasks.find({ ids })).map((task) => [task.id, task.name]));
  }
}
