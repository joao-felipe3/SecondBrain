// Ritual "Encerrar o dia" (Fase 9, Fatia 6): regras puras, sem banco.
import type { TaskRecord } from '../../tasks/domain/task.types';
import { dayStartMs } from '../anchor.util';

export const CLOSING_TUNING = {
  /** Itens que o "Eu de hoje" deixa preparados para o de amanhã. */
  prepareMax: 3,
  /** Micro-passos aceitos ao quebrar uma pendência. */
  stepsMax: 8,
  stepMaxLength: 120,
} as const;

/** Destinos de uma pendência: ancorar amanhã, guardar (estante, sem aviso), arquivar, quebrar em micro-passos. */
export const CLOSING_DESTINATIONS = ['anchor', 'park', 'archive', 'split'] as const;
export type ClosingDestination = (typeof CLOSING_DESTINATIONS)[number];

/** Sem escolha, a pendência é guardada: fechar o dia nunca pune nem apaga. */
export const DEFAULT_DESTINATION: ClosingDestination = 'park';

export function destinationOf(value: unknown): ClosingDestination {
  return CLOSING_DESTINATIONS.includes(value as ClosingDestination)
    ? (value as ClosingDestination)
    : DEFAULT_DESTINATION;
}

/** Micro-passos limpos: sem vazios, sem repetidos, com tamanho e quantidade limitados. */
export function cleanSteps(steps: unknown): string[] {
  if (!Array.isArray(steps)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of steps) {
    const text = typeof raw === 'string' ? raw.trim().slice(0, CLOSING_TUNING.stepMaxLength) : '';
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length >= CLOSING_TUNING.stepsMax) break;
  }
  return out;
}

/**
 * Uma tarefa fica pendente no fim do dia se está aberta, fora da estante e tem a ver com o dia: presa a uma âncora
 * dele, em andamento ou com prazo dentro dele.
 */
export function isPendingOfDay(task: TaskRecord, day: string, tzOffsetMinutes = 0): boolean {
  if (task.isConcluded || task.status === 'done' || task.shelf) return false;
  if (task.anchorDay === day) return true;
  if (task.status === 'doing') return true;
  if (!task.deadline) return false;
  const start = dayStartMs(day, tzOffsetMinutes);
  const due = new Date(task.deadline).getTime();
  return due >= start && due < start + 86_400_000;
}

/** O checklist da tarefa com os micro-passos novos no fim (os que já existem não repetem). */
export function withSteps(
  current: TaskRecord['checklist'],
  steps: string[],
): Array<string | { item: string; completed: boolean; order: number }> {
  const base = Array.isArray(current) ? [...current] : [];
  const have = new Set(base.map((e) => (typeof e === 'string' ? e : e.item).toLowerCase()));
  let order = base.length;
  for (const step of steps) {
    if (have.has(step.toLowerCase())) continue;
    base.push({ item: step, completed: false, order: order++ });
  }
  return base;
}
