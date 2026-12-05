import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { POMODORO_SESSION_LOGGED, PomodoroSessionLoggedEvent } from './pomodoro.events';
import {
  PomodoroSession,
  SESSION_KINDS,
  SWITCH_REASONS,
  type SessionKind,
  type SwitchReason,
} from './pomodoro-session.schema';

export const MAX_SESSION_SECONDS = 3 * 60 * 60;
export const MAX_QUERY_RESULTS = 500;

export interface SessionInput {
  taskId?: unknown;
  kind?: unknown;
  plannedSeconds?: unknown;
  actualSeconds?: unknown;
  completed?: unknown;
  switchReason?: unknown;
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
  startedAt: Date;
  endedAt: Date;
}

const seconds = (value: unknown, min: number): number | null => {
  const n = typeof value === 'string' && value.trim() ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= MAX_SESSION_SECONDS ? n : null;
};

const asDate = (value: unknown): Date | null => {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** Valida e limpa uma sessão: tipo, tempos em segundos inteiros, datas e a razão de troca (só em foco). */
export function sanitizeSession(input: SessionInput): CleanSession {
  const kind = SESSION_KINDS.find((k) => k === input?.kind);
  if (!kind) throw new BadRequestException('Tipo de sessão inválido.');

  const plannedSeconds = seconds(input?.plannedSeconds, 1);
  const actualSeconds = seconds(input?.actualSeconds, 0);
  if (plannedSeconds === null || actualSeconds === null) {
    throw new BadRequestException('Os tempos da sessão precisam ser segundos inteiros (até 3 horas).');
  }

  const startedAt = asDate(input?.startedAt);
  const endedAt = asDate(input?.endedAt);
  if (!startedAt || !endedAt || endedAt.getTime() < startedAt.getTime()) {
    throw new BadRequestException('As datas da sessão são inválidas.');
  }

  const taskId =
    typeof input?.taskId === 'string' && input.taskId.trim() ? input.taskId.trim().slice(0, 64) : null;
  if ((kind === 'focus' || kind === 'sprint') && !taskId) {
    throw new BadRequestException('Uma sessão de foco precisa de uma tarefa.');
  }

  const switchReason =
    kind === 'focus' || kind === 'sprint'
      ? (SWITCH_REASONS.find((r) => r === input?.switchReason) ?? null)
      : null;

  return {
    taskId: kind === 'short-break' || kind === 'long-break' ? null : taskId,
    kind,
    plannedSeconds,
    actualSeconds,
    completed: input?.completed === true,
    switchReason,
    startedAt,
    endedAt,
  };
}

@Injectable()
export class PomodoroService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly model: Model<PomodoroSession>,
    @Optional() private readonly eventEmitter?: EventEmitter2,
  ) {}

  /** Grava a sessão e avisa quem escuta (`pomodoro.session_logged`): a gamificação dá XP pelo foco. */
  async create(userId: string, input: SessionInput) {
    const clean = sanitizeSession(input);
    const saved = await this.model.create({ userId: String(userId), ...clean });
    // a gamificação dá XP pelo foco em outro módulo; aqui só avisa
    this.eventEmitter?.emit(
      POMODORO_SESSION_LOGGED,
      new PomodoroSessionLoggedEvent(String(userId), {
        id: String(saved._id),
        taskId: clean.taskId,
        kind: clean.kind,
        plannedSeconds: clean.plannedSeconds,
        actualSeconds: clean.actualSeconds,
        completed: clean.completed,
        startedAt: clean.startedAt,
        endedAt: clean.endedAt,
      }),
    );
    return saved;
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
}
