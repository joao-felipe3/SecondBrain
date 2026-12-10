// Âncoras (Fase 9, Fatia 2): eventos fortes da rotina (refeição, "Chegar em casa", pós-aula) que destravam tarefas.
// Funções puras: o serviço lê o banco e o relógio e passa tudo pronto. O Combo X2 vive em `gamification`, que só
// pergunta aqui se a janela ainda vale.
import { segmentsAround, type RoutineBlockData, type RoutineKind } from './routine.util';

export const ANCHOR_TUNING = {
  /** Depois de concluir a âncora, o Combo X2 vale por tantos minutos. */
  comboWindowMinutes: 30,
  /** Tarefas presas à mesma âncora no mesmo dia. */
  stackMax: 3,
} as const;

/** Prefixo do id de uma âncora avulsa (sem bloco na rotina), ex.: `manual:cheguei-em-casa`. */
export const MANUAL_ANCHOR_PREFIX = 'manual:';
export const isManualAnchor = (blockId: string) => blockId.startsWith(MANUAL_ANCHOR_PREFIX);

/**
 * `upcoming`: ainda não chegou a hora; `due`: no horário e sem toque; `done`: o usuário tocou;
 * `unregistered`: o horário passou sem toque (não pune: só não vale o Combo).
 */
export type AnchorStatus = 'upcoming' | 'due' | 'done' | 'unregistered';

export interface AnchorCompletionData {
  blockId: string;
  completedAt: Date;
  /** Nome de uma âncora avulsa. */
  label?: string | null;
}

export interface AnchorOccurrence {
  blockId: string;
  name: string;
  kind: RoutineKind | 'manual';
  /** Minutos desde a meia-noite do dia local (a âncora avulsa tem início e fim iguais ao toque). */
  start: number;
  end: number;
  status: AnchorStatus;
  completedAt: string | null;
}

/** Meia-noite do dia local em milissegundos UTC. `tzOffsetMinutes` é o de `Date#getTimezoneOffset` do cliente. */
export function dayStartMs(day: string, tzOffsetMinutes = 0): number {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d) + tzOffsetMinutes * 60_000;
}

/** Minutos do dia local em que `at` cai (pode passar de 1440 ou ser negativo se for outro dia). */
export function minuteOfDay(at: Date, day: string, tzOffsetMinutes = 0): number {
  return Math.floor((at.getTime() - dayStartMs(day, tzOffsetMinutes)) / 60_000);
}

function statusOf(done: boolean, start: number, end: number, nowMinute: number): AnchorStatus {
  if (done) return 'done';
  if (nowMinute >= end) return 'unregistered';
  return nowMinute >= start ? 'due' : 'upcoming';
}

/**
 * As âncoras de um dia: os blocos marcados como âncora que começam nele, mais as avulsas já tocadas. Em ordem de hora.
 * Uma âncora sem toque cujo horário passou fica `unregistered`.
 */
export function anchorOccurrences(
  blocks: RoutineBlockData[],
  day: string,
  completions: AnchorCompletionData[],
  nowMinute: number,
  tzOffsetMinutes = 0,
): AnchorOccurrence[] {
  const byBlock = new Map(completions.map((c) => [c.blockId, c]));
  const list: AnchorOccurrence[] = [];
  for (const seg of segmentsAround(blocks, day)) {
    if (!seg.isAnchor || seg.start < 0 || seg.start >= 1440) continue;
    const completion = byBlock.get(seg.blockId);
    list.push({
      blockId: seg.blockId,
      name: seg.name,
      kind: seg.kind,
      start: seg.start,
      end: seg.end,
      status: statusOf(Boolean(completion), seg.start, seg.end, nowMinute),
      completedAt: completion ? completion.completedAt.toISOString() : null,
    });
  }
  for (const completion of completions) {
    if (!isManualAnchor(completion.blockId)) continue;
    const at = minuteOfDay(completion.completedAt, day, tzOffsetMinutes);
    list.push({
      blockId: completion.blockId,
      name: completion.label || 'Âncora avulsa',
      kind: 'manual',
      start: at,
      end: at,
      status: 'done',
      completedAt: completion.completedAt.toISOString(),
    });
  }
  return list.sort((a, b) => a.start - b.start || a.end - b.end);
}

/** O Combo X2 ainda vale em `at`? Vale de zero até a janela inclusive; antes do toque, nunca. */
export function comboActive(
  completedAt: Date | null | undefined,
  at: Date,
  windowMinutes: number = ANCHOR_TUNING.comboWindowMinutes,
): boolean {
  if (!completedAt) return false;
  const elapsed = at.getTime() - completedAt.getTime();
  return elapsed >= 0 && elapsed <= windowMinutes * 60_000;
}

/**
 * Âncora substituta (Q33): quando a original ficou sem registro, sugere a próxima âncora do dia que ainda não passou.
 * Nunca move nada sozinha; quem aceita é o usuário.
 */
export function substituteAnchor(
  missed: AnchorOccurrence,
  occurrences: AnchorOccurrence[],
): AnchorOccurrence | null {
  if (missed.status !== 'unregistered') return null;
  return (
    occurrences.find(
      (o) =>
        o.blockId !== missed.blockId &&
        o.start >= missed.end &&
        (o.status === 'upcoming' || o.status === 'due'),
    ) ?? null
  );
}

/**
 * A situação de uma tarefa presa a uma âncora: `waiting` (âncora pendente), `ready` (âncora feita e Combo valendo),
 * `window-lost` (âncora feita, mas a janela passou) e `anchor-missed` (âncora sem registro). Só `ready` rende o Combo;
 * nenhuma das outras bloqueia a conclusão da tarefa.
 */
export type AnchoredTaskState = 'waiting' | 'ready' | 'window-lost' | 'anchor-missed';

export function anchoredTaskState(
  anchor: Pick<AnchorOccurrence, 'status' | 'completedAt'> | undefined,
  now: Date,
): AnchoredTaskState {
  if (!anchor || anchor.status === 'upcoming' || anchor.status === 'due') return 'waiting';
  if (anchor.status === 'unregistered') return 'anchor-missed';
  return comboActive(anchor.completedAt ? new Date(anchor.completedAt) : null, now)
    ? 'ready'
    : 'window-lost';
}

/** Cabe mais uma tarefa nesta âncora? */
export const canStackMore = (current: number): boolean => current < ANCHOR_TUNING.stackMax;
