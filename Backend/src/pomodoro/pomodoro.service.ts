import { BadRequestException, Injectable, NotFoundException, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  DomainEventBus,
  DomainEvents,
  PomodoroSessionLoggedEvent,
  PomodoroSessionTrackedEvent,
  PomodoroSessionUntrackedEvent,
} from '../shared/events';
import { TaskRepository } from '../tasks/repositories/task.repository';
import { SettingsService } from '../settings/settings.service';
import { SETTINGS_DEFAULTS } from '../settings/settings.defaults';
import {
  INTERRUPTION_REASONS,
  INTERRUPTION_SOURCES,
  MAKER_DURATIONS_MIN,
  PomodoroSession,
  RATABLE_SECONDS,
  SESSION_KINDS,
  SWITCH_REASONS,
  TRACKED_KIND,
  type MakerDebrief,
  type MakerInterruption,
  type SessionKind,
  type SwitchReason,
} from './pomodoro-session.schema';
import { freeRanges, type TimeRange } from './free-ranges.util';

export const MAX_SESSION_SECONDS = 3 * 60 * 60;
export const MAX_QUERY_RESULTS = 500;
const MAKER_SECONDS_SET = new Set<number>(MAKER_DURATIONS_MIN.map((m) => m * 60));

export interface SessionInput {
  taskId?: unknown;
  kind?: unknown;
  plannedSeconds?: unknown;
  actualSeconds?: unknown;
  completed?: unknown;
  switchReason?: unknown;
  intention?: unknown;
  firstTouch?: unknown;
  debrief?: unknown;
  interruptions?: unknown;
  startedAt?: unknown;
  endedAt?: unknown;
}

export interface CleanSession {
  taskId: string | null;
  kind: SessionKind;
  plannedSeconds: number;
  actualSeconds: number;
  completed: boolean;
  switchReason: SwitchReason | null;
  intention: string | null;
  firstTouch: string | null;
  debrief: MakerDebrief | null;
  interruptions: MakerInterruption[];
  startedAt: Date;
  endedAt: Date;
}

const seconds = (value: unknown, min: number): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= MAX_SESSION_SECONDS ? n : null;
};

const asDate = (value: unknown): Date | null => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const cleanText = (value: unknown, max: number): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
};

function sanitizeDebrief(raw: unknown): MakerDebrief | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const progress = cleanText(obj.progress, 280);
  const nextStep = cleanText(obj.nextStep, 280);
  const blocker = cleanText(obj.blocker, 280);
  const intrusions = Array.isArray(obj.intrusions)
    ? obj.intrusions
        .map((item) => cleanText(item, 140))
        .filter((item): item is string => Boolean(item))
        .slice(0, 10)
    : undefined;
  const result: MakerDebrief = {
    ...(progress ? { progress } : {}),
    ...(nextStep ? { nextStep } : {}),
    ...(blocker ? { blocker } : {}),
    ...(intrusions && intrusions.length ? { intrusions } : {}),
  };
  return Object.keys(result).length ? result : null;
}

function sanitizeInterruptions(raw: unknown): MakerInterruption[] {
  if (!Array.isArray(raw)) return [];
  const list: MakerInterruption[] = [];
  for (const item of raw) {
    if (list.length >= 20) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const at = asDate(obj.at);
    const reason = INTERRUPTION_REASONS.find((r) => r === obj.reason);
    if (!at || !reason) continue;
    const source = INTERRUPTION_SOURCES.find((s) => s === obj.source) ?? 'manual';
    const note = cleanText(obj.note, 140);
    list.push({ at, reason, source, ...(note ? { note } : {}) });
  }
  return list;
}

/** Valida e limpa uma sessão: tipo, tempos em segundos inteiros, datas e a razão de troca (só em foco/maker). */
export function sanitizeSession(input: SessionInput): CleanSession {
  const kind = SESSION_KINDS.find((k) => k === input?.kind);
  if (!kind) throw new BadRequestException('Tipo de sessão inválido.');

  const plannedSeconds = seconds(input?.plannedSeconds, 1);
  const actualSeconds = seconds(input?.actualSeconds, 0);
  if (plannedSeconds === null || actualSeconds === null) {
    throw new BadRequestException('Os tempos da sessão precisam ser segundos inteiros (até 3 horas).');
  }
  if (kind === 'maker' && !MAKER_SECONDS_SET.has(plannedSeconds)) {
    throw new BadRequestException('Bloco Maker aceita apenas 60, 90 ou 120 minutos.');
  }

  const startedAt = asDate(input?.startedAt);
  const endedAt = asDate(input?.endedAt);
  if (!startedAt || !endedAt || endedAt.getTime() < startedAt.getTime()) {
    throw new BadRequestException('As datas da sessão são inválidas.');
  }

  const taskId =
    typeof input?.taskId === 'string' && input.taskId.trim() ? input.taskId.trim().slice(0, 64) : null;
  if ((kind === 'focus' || kind === 'sprint' || kind === 'maker') && !taskId) {
    throw new BadRequestException('Uma sessão de foco precisa de uma tarefa.');
  }

  const acceptsTask = kind === 'focus' || kind === 'sprint' || kind === 'maker';
  const switchReason = acceptsTask
    ? (SWITCH_REASONS.find((r) => r === input?.switchReason) ?? null)
    : null;

  const isMaker = kind === 'maker';
  return {
    taskId: kind === 'short-break' || kind === 'long-break' ? null : taskId,
    kind,
    plannedSeconds,
    actualSeconds,
    completed: input?.completed === true,
    switchReason,
    intention: isMaker ? (cleanText(input?.intention, 200) ?? null) : null,
    firstTouch: isMaker ? (cleanText(input?.firstTouch, 200) ?? null) : null,
    debrief: acceptsTask ? sanitizeDebrief(input?.debrief) : null,
    interruptions: isMaker ? sanitizeInterruptions(input?.interruptions) : [],
    startedAt,
    endedAt,
  };
}

export const DEEP_WORK_TARGET_MINUTES = 240;

const pad2 = (n: number) => String(n).padStart(2, '0');
const normalizeTzOffset = (value: unknown): number => {
  const n = Number(value);
  if (!Number.isInteger(n) || n < -840 || n > 840) return 0;
  return n;
};

@Injectable()
export class PomodoroService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly model: Model<PomodoroSession>,
    @Optional() private readonly events?: DomainEventBus,
    @Optional() private readonly tasks?: TaskRepository,
    @Optional() private readonly settings?: SettingsService,
  ) {}

  /**
   * Valida o início de uma sessão. Para Bloco Maker em Quest profunda, exige critério observável
   * de concluído (`successCriteria`) no body ou já salvo na tarefa (Fase 12, item 27).
   */
  async startSession(
    userId: string,
    input: { kind: SessionKind; taskId?: string; successCriteria?: string },
  ) {
    const kind = SESSION_KINDS.find((k) => k === input?.kind);
    if (!kind) throw new BadRequestException('Tipo de sessão inválido.');

    const taskId = cleanText(input?.taskId, 64) ?? null;
    if ((kind === 'focus' || kind === 'sprint' || kind === 'maker') && !taskId) {
      throw new BadRequestException('Uma sessão de foco precisa de uma tarefa.');
    }

    const incomingCriteria = cleanText(input?.successCriteria, 200);
    let isDeepQuest = false;
    let resolvedCriteria = incomingCriteria;

    if (kind === 'maker' && taskId && this.tasks) {
      const task = await this.tasks.findById(taskId);
      if (task) {
        const userSettings = this.settings ? await this.settings.getSettings(userId) : null;
        const minDiff =
          userSettings?.deepMissionMinDifficulty ?? SETTINGS_DEFAULTS.deepMissionMinDifficulty;
        const minPomos =
          userSettings?.deepMissionMinPomodoros ?? SETTINGS_DEFAULTS.deepMissionMinPomodoros;

        const isQuest = (task.kind ?? 'quest') === 'quest';
        isDeepQuest =
          isQuest &&
          (Number(task.difficult ?? 1) >= minDiff || Number(task.pomodorosPlanned ?? 0) >= minPomos);

        const taskCriteria = cleanText(task.successCriteria, 200);
        resolvedCriteria = incomingCriteria ?? taskCriteria;

        if (isDeepQuest && !resolvedCriteria) {
          throw new BadRequestException(
            'Quest profunda exige um critério observável de concluído antes de iniciar um Bloco Maker.',
          );
        }

        if (incomingCriteria && incomingCriteria !== taskCriteria) {
          await this.tasks.update(taskId, { successCriteria: incomingCriteria });
        }
      }
    }

    return {
      allowed: true,
      kind,
      taskId,
      isDeepQuest,
      successCriteria: resolvedCriteria ?? null,
    };
  }

  /** Grava a sessão e avisa quem escuta (`pomodoro.session_logged`): a gamificação dá XP pelo foco. */
  async create(userId: string, input: SessionInput) {
    const clean = sanitizeSession(input);
    // o celular reenvia quando a resposta se perde no caminho: a mesma sessão não pode render duas vezes
    const { taskId, kind, startedAt, endedAt } = clean;
    const repeated = await this.model.findOne({
      userId: { $eq: String(userId) },
      taskId: { $eq: taskId },
      kind: { $eq: kind },
      startedAt: { $eq: startedAt },
      endedAt: { $eq: endedAt },
    });
    if (repeated) return repeated;
    const saved = await this.model.create({ userId: String(userId), ...clean });
    // a gamificação dá XP pelo foco em outro módulo; aqui só avisa
    this.events?.publish(
      DomainEvents.PomodoroSessionLogged,
      new PomodoroSessionLoggedEvent(String(userId), {
        id: String(saved._id),
        taskId: clean.taskId,
        kind: clean.kind,
        plannedSeconds: clean.plannedSeconds,
        actualSeconds: clean.actualSeconds,
        completed: clean.completed,
        startedAt: clean.startedAt,
        endedAt: clean.endedAt,
        interruptionCount: clean.interruptions.length,
      }),
    );
    return saved;
  }

  /** O que sobra de um horário depois de tirar o trabalho já registrado nele, com ou sem cronômetro. */
  private async freeRangesIn(userId: string, startedAt: Date, endedAt: Date): Promise<TimeRange[]> {
    const taken = await this.model
      .find({
        userId: String(userId),
        kind: { $in: ['focus', 'sprint', 'maker', TRACKED_KIND] },
        startedAt: { $lt: endedAt },
        endedAt: { $gt: startedAt },
      })
      .select({ startedAt: 1, endedAt: 1 })
      .lean();
    return freeRanges({ startedAt, endedAt }, taken, MAX_SESSION_SECONDS);
  }

  /** Os períodos de trabalho registrados nesta tarefa que tocam o horário. */
  async workedOn(userId: string, taskId: string, startedAt: Date, endedAt: Date): Promise<TimeRange[]> {
    const rows = await this.model
      .find({
        userId: String(userId),
        taskId: String(taskId),
        kind: { $in: ['focus', 'sprint', 'maker', TRACKED_KIND] },
        startedAt: { $lt: endedAt },
        endedAt: { $gt: startedAt },
      })
      .select({ startedAt: 1, endedAt: 1 })
      .lean();
    return rows.map((row) => ({ startedAt: row.startedAt, endedAt: row.endedAt }));
  }

  async freeMinutes(userId: string, startedAt: Date, endedAt: Date): Promise<number> {
    const ranges = await this.freeRangesIn(userId, startedAt, endedAt);
    return Math.round(ranges.reduce((sum, r) => sum + +r.endedAt - +r.startedAt, 0) / 60_000);
  }

  /**
   * Grava o tempo sem cronômetro que a pessoa confirmou (ADR-024), pulando o que já estava registrado: o tempo conta
   * uma vez. Devolve o que entrou, para poder desfazer. Não publica `pomodoro.session_logged`, que encerraria o combate e a
   * Aventura em andamento. `rewarded`: o estudo na Academia já tem a recompensa dele, e este registro não rende outra.
   */
  async recordTracked(
    userId: string,
    input: { taskId: string; startedAt: Date; endedAt: Date; rewarded?: boolean },
  ): Promise<{ seconds: number; sessionIds: string[] }> {
    const ranges = await this.freeRangesIn(userId, input.startedAt, input.endedAt);
    if (!ranges.length) return { seconds: 0, sessionIds: [] };
    const saved = await this.model.insertMany(
      ranges.map((range) => {
        const seconds = Math.round((+range.endedAt - +range.startedAt) / 1000);
        return {
          userId: String(userId),
          taskId: input.taskId,
          kind: TRACKED_KIND,
          plannedSeconds: seconds,
          actualSeconds: seconds,
          completed: true,
          ...range,
        };
      }),
    );
    const total = saved.reduce((sum, session) => sum + session.actualSeconds, 0);
    if (!input.rewarded) {
      this.events?.publish(
        DomainEvents.PomodoroSessionTracked,
        new PomodoroSessionTrackedEvent(String(userId), {
          id: String(saved[0]._id),
          taskId: input.taskId,
          seconds: total,
          endedAt: input.endedAt,
        }),
      );
    }
    return { seconds: total, sessionIds: saved.map((session) => String(session._id)) };
  }

  /** Desfaz um registro de tempo deduzido. Sessão de cronômetro nunca sai por aqui. */
  async removeTracked(userId: string, sessionIds: string[]): Promise<void> {
    if (!sessionIds.length) return;
    await this.model.deleteMany({
      _id: { $in: sessionIds },
      userId: String(userId),
      kind: TRACKED_KIND,
    });
    this.events?.publish(
      DomainEvents.PomodoroSessionUntracked,
      new PomodoroSessionUntrackedEvent(String(userId), sessionIds[0]),
    );
  }

  /** Minutos registrados nesta tarefa até hoje, com ou sem cronômetro. */
  async minutesOn(userId: string, taskId: string): Promise<number> {
    const [row] = await this.model.aggregate<{ seconds: number }>([
      {
        $match: {
          userId: String(userId),
          taskId: String(taskId),
          kind: { $in: ['focus', 'sprint', 'maker', TRACKED_KIND] },
        },
      },
      { $group: { _id: null, seconds: { $sum: '$actualSeconds' } } },
    ]);
    return Math.round((row?.seconds ?? 0) / 60);
  }

  /** Minutos registrados em cada tarefa, com ou sem cronômetro. Tarefa sem tempo não aparece. */
  async minutesByTask(userId: string, taskIds: readonly string[]): Promise<Map<string, number>> {
    if (!taskIds.length) return new Map();
    const rows = await this.model.aggregate<{ _id: string; seconds: number }>([
      {
        $match: {
          userId: String(userId),
          taskId: { $in: [...taskIds] },
          kind: { $in: ['focus', 'sprint', 'maker', TRACKED_KIND] },
        },
      },
      { $group: { _id: '$taskId', seconds: { $sum: '$actualSeconds' } } },
    ]);
    return new Map(rows.map(({ _id, seconds }) => [_id, Math.round(seconds / 60)]));
  }

  /**
   * Interrupção vista pelo Guardião do OS (Fase 13) num Bloco Maker já gravado. Sem bloco nesse horário, não faz nada;
   * o mesmo horário não entra duas vezes, e o limite de 20 do bloco continua valendo.
   */
  async addGuardianInterruption(userId: string, visit: { at: Date; note: string }): Promise<void> {
    await this.model
      .updateOne(
        {
          userId: String(userId),
          kind: 'maker',
          startedAt: { $lte: visit.at },
          endedAt: { $gte: visit.at },
          'interruptions.at': { $ne: visit.at },
          'interruptions.19': { $exists: false },
        },
        {
          $push: {
            interruptions: { at: visit.at, reason: 'other', note: visit.note, source: 'os-guardian' },
          },
        },
      )
      .exec();
  }

  /** Sessões do usuário, da mais nova para a mais velha; `from`/`to` (ISO) filtram o início; no máximo 500. */
  list(userId: string, query: { from?: string; to?: string; taskId?: string } = {}) {
    const filter: Record<string, unknown> = { userId: String(userId) };
    const from = query.from ? asDate(query.from) : null;
    const to = query.to ? asDate(query.to) : null;
    if (query.from && !from) throw new BadRequestException('Data "from" inválida.');
    if (query.to && !to) throw new BadRequestException('Data "to" inválida.');
    if (from || to) {
      filter.startedAt = { ...(from ? { $gte: from } : {}), ...(to ? { $lte: to } : {}) };
    }
    if (query.taskId) filter.taskId = String(query.taskId);
    return this.model.find(filter).sort({ startedAt: -1 }).limit(MAX_QUERY_RESULTS);
  }

  /** O "próximo passo ao retomar" mais recente da tarefa; `null` se ela não tem nenhum. */
  async nextStep(userId: string, taskId: string): Promise<{ text: string; at: string } | null> {
    const last = await this.model
      .findOne({
        userId: { $eq: String(userId) },
        taskId: { $eq: String(taskId) },
        'debrief.nextStep': { $exists: true },
      })
      .sort({ startedAt: -1 })
      .select('debrief endedAt')
      .lean();
    const text = last?.debrief?.nextStep;
    return text ? { text, at: last.endedAt.toISOString() } : null;
  }

  /** Guarda (ou apaga, com `null`) a nota de uma sessão de 25 min ou mais. */
  async rate(userId: string, id: string, quality: number | null): Promise<void> {
    const { matchedCount } = await this.model.updateOne(
      {
        _id: { $eq: id },
        userId: { $eq: userId },
        kind: { $nin: ['short-break', 'long-break'] },
        actualSeconds: { $gte: RATABLE_SECONDS },
      },
      { $set: { quality } },
    );
    if (!matchedCount)
      throw new NotFoundException('Esta sessão não existe ou é curta demais para nota.');
  }

  /** Placar diário de Deep Work (`focus` + `maker` concluídos hoje no fuso do usuário vs meta de 4h). */
  async deepWorkToday(userId: string, tzOffsetMinutes = 0, now = new Date()) {
    const offset = normalizeTzOffset(tzOffsetMinutes);
    const localMs = now.getTime() - offset * 60_000;
    const localDate = new Date(localMs);
    const y = localDate.getUTCFullYear();
    const m = localDate.getUTCMonth();
    const d = localDate.getUTCDate();
    const dayKey = `${y}-${pad2(m + 1)}-${pad2(d)}`;

    const dayStartUtcMs = Date.UTC(y, m, d) + offset * 60_000;
    const dayStart = new Date(dayStartUtcMs);
    const dayEnd = new Date(dayStartUtcMs + 24 * 60 * 60 * 1000);

    const sessions = await this.model
      .find({
        userId: String(userId),
        completed: true,
        kind: { $in: ['focus', 'maker'] },
        endedAt: { $gte: dayStart, $lt: dayEnd },
      })
      .sort({ endedAt: -1 })
      .lean();

    const totalSeconds = sessions.reduce((acc, s) => acc + Math.max(0, Number(s.actualSeconds ?? 0)), 0);
    const minutesToday = Math.round(totalSeconds / 60);

    return {
      dayKey,
      minutesToday,
      targetMinutes: DEEP_WORK_TARGET_MINUTES,
      reachedFourHours: minutesToday >= DEEP_WORK_TARGET_MINUTES,
      sessions,
    };
  }
}
