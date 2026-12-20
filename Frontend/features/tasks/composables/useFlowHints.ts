import type { Task } from '~/models/Task';

export interface LocalFlowHint {
  kind: 'anxious' | 'bored';
  shortLabel: 'Decompor' | 'Batch';
  suggestion: string;
}

export function classifyTaskFlow(task: Partial<Task>, focusMinutes = 25): LocalFlowHint | null {
  if (!task || task.isConcluded || task.status === 'done') return null;

  const difficulty = Number(task.difficult ?? 2);
  const pomos = Number(task.pomodorosPlanned ?? 0);
  const postpones = Number((task as unknown as { postponeCount?: number }).postponeCount ?? 0);
  const estimatedMinutes =
    task.pertExpectedMinutes && task.pertExpectedMinutes > 0
      ? task.pertExpectedMinutes
      : Math.max(1, pomos || 1) * focusMinutes;

  if (difficulty >= 4 || pomos >= 4 || postpones >= 2) {
    return {
      kind: 'anxious',
      shortLabel: 'Decompor',
      suggestion: 'Dividir em sub-passos ou Sprint 5m',
    };
  }

  const isRepetitiveUpkeep =
    task.kind === 'upkeep' && Boolean(task.recurrency) && task.recurrency !== 'no-recurrence';

  if (difficulty <= 1 || estimatedMinutes <= 15 || isRepetitiveUpkeep) {
    return {
      kind: 'bored',
      shortLabel: 'Batch',
      suggestion: 'Agrupar em lote com tarefas curtas',
    };
  }

  return null;
}

export function applyLearnedMultiplier(
  basePomodoros: number,
  tags: string[],
  multipliers: Record<string, number>,
): { matchedTag: string; multiplier: number; suggestedPomodoros: number } | null {
  if (!tags.length || !multipliers) return null;
  for (const raw of tags) {
    const key = String(raw).trim().toLowerCase();
    const mult = multipliers[key];
    if (typeof mult === 'number' && Number.isFinite(mult) && mult > 0) {
      return {
        matchedTag: key,
        multiplier: mult,
        suggestedPomodoros: Math.max(1, Math.round(Math.max(1, basePomodoros) * mult)),
      };
    }
  }
  return null;
}
