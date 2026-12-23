import { effortFacts, periodOfMinute, type EffortTaskKind } from '../../gamification/rules/effort.util';

/** A situação em que algo aconteceu com uma tarefa: hora, tipo, etiquetas, Energia e clareza. */
export interface MomentFacts {
  /** Bloco de 6 h do dia local: madrugada, manhã, tarde ou noite (0 a 3). */
  period: number;
  taskKind: EffortTaskKind;
  tags: string[];
  /** Energia de 0 a 100; `null` quando não havia leitura. */
  energy: number | null;
  /** A tarefa não dizia o que fazer nem quando está pronta. */
  vague: boolean;
}

const MIN_DESCRIPTION = 20;
const filled = (value: unknown): boolean => typeof value === 'string' && value.trim().length > 0;

/** Sem critério, sem definição de pronto, sem passos e quase sem descrição. */
export function isVague(task: Record<string, unknown>): boolean {
  if (filled(task.definitionOfDone) || filled(task.successCriteria)) return false;
  if (Array.isArray(task.checklist) && task.checklist.length > 0) return false;
  return typeof task.description !== 'string' || task.description.trim().length < MIN_DESCRIPTION;
}

export function momentFacts(
  task: Record<string, unknown>,
  at: Date,
  tz: number,
  energy: number | null,
): MomentFacts {
  const local = new Date(at.getTime() - tz * 60_000);
  const { taskKind, tags } = effortFacts(task);
  return {
    period: periodOfMinute(local.getUTCHours() * 60 + local.getUTCMinutes()),
    taskKind,
    tags,
    energy,
    vague: isVague(task),
  };
}
