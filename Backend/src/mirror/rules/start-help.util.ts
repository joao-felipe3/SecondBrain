// Ajuda para começar (Fase 15B, item 18): o que a tarefa adiada mostra. Regras puras.
import { AVOIDANCE_WAYS, type Way } from './debrief.util';

/** A partir de quantos adiamentos uma tarefa conta como travada. */
export const STUCK_POSTPONES = 2;

/** `not-now` dispensa a ajuda; as respostas valem para o jeito escolhido por último. */
export const START_HELP_CHOICES = [...AVOIDANCE_WAYS, 'helped', 'not-helped', 'not-now'] as const;
export type StartHelpChoice = (typeof START_HELP_CHOICES)[number];

/** A última escolha da pessoa nesta tarefa. `way` nulo: ela dispensou a ajuda. */
export interface StartHelpRecord {
  way: Way | null;
  /** `null`: ainda não respondeu se ajudou. */
  helped: boolean | null;
  /** Quantas vezes a tarefa já tinha sido adiada. */
  postponeCount: number;
}

export type StartHelpView = { status: 'hidden' | 'offer' } | { status: 'asking'; way: Way };

/** Depois de ajudar, ou de ser dispensada, a ajuda só volta se a tarefa for adiada de novo. */
export function startHelpView(
  task: { isConcluded?: boolean; postponeCount?: number },
  last: StartHelpRecord | null,
): StartHelpView {
  const postpones = task.postponeCount ?? 0;
  if (task.isConcluded || postpones < STUCK_POSTPONES) return { status: 'hidden' };
  if (!last || last.postponeCount < postpones) return { status: 'offer' };
  if (!last.way || last.helped) return { status: 'hidden' };
  return last.helped === null ? { status: 'asking', way: last.way } : { status: 'offer' };
}
