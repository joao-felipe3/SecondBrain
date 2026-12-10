import { BadRequestException, Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { DomainEventBus, DomainEvents, PomodoroSessionLoggedEvent } from '../shared/events';
import {
  INTERRUPTION_REASONS,
  INTERRUPTION_SOURCES,
  MAKER_DURATIONS_MIN,
  PomodoroSession,
  SESSION_KINDS,
  SWITCH_REASONS,
  type MakerDebrief,
  type MakerInterruption,
  type SessionKind,
  type SwitchReason,
} from './pomodoro-session.schema';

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
    debrief: isMaker ? sanitizeDebrief(input?.debrief) : null,
    interruptions: isMaker ? sanitizeInterruptions(input?.interruptions) : [],
    startedAt,
    endedAt,
  };
}

@Injectable()
export class PomodoroService {
  constructor(
    @InjectModel(PomodoroSession.name) private readonly model: Model<PomodoroSession>,
    @Optional() private readonly events?: DomainEventBus,
  ) {}

  /** Grava a sessão e avisa quem escuta (`pomodoro.session_logged`): a gamificação dá XP pelo foco. */
  async create(userId: string, input: SessionInput) {
    const clean = sanitizeSession(input);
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
