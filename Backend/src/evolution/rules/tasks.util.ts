import type { Bottleneck, Way } from '../../mirror/rules/debrief.util';

// Aba Tarefas da tela Evolução (Fase 17, item 3): regras puras.

/** Abaixo disto o gráfico enganaria, e a tela diz quanto falta. */
export const TASKS_NEEDS = { minEstimates: 10, minAnswers: 6 } as const;

/** Até quanto da previsão, para mais ou para menos, ainda é "perto". */
const CLOSE = 0.25;

/** Uma tarefa terminada: minutos previstos e minutos registrados. */
export interface TaskEstimate {
  planned: number;
  actual: number;
}

export interface EstimateTotals {
  tasks: number;
  /** Quantas ficaram perto do previsto: a soma sozinha esconde um erro para mais e outro para menos. */
  close: number;
  planned: number;
  actual: number;
}

export function totalsOf(tasks: readonly TaskEstimate[]): EstimateTotals {
  const sum = (key: keyof TaskEstimate) =>
    Math.round(tasks.reduce((total, task) => total + task[key], 0));
  return {
    tasks: tasks.length,
    close: tasks.filter(({ planned, actual }) => Math.abs(actual - planned) <= planned * CLOSE).length,
    planned: sum('planned'),
    actual: sum('actual'),
  };
}

/** Minutos previstos, com a mesma conta do Viés de estimativa. `null`: a tarefa não tinha previsão. */
export function plannedMinutesOf(
  task: { pertExpectedMinutes?: number; pomodorosPlanned?: number },
  focusMinutes: number,
): number | null {
  const minutes = task.pertExpectedMinutes || (task.pomodorosPlanned ?? 0) * focusMinutes;
  return minutes > 0 ? minutes : null;
}

export interface DebriefAnswer {
  bottleneck?: Bottleneck | null;
  worked?: Way | null;
}

/** As respostas da conversa curta, da mais comum para a menos. Quem deixou a pergunta em branco não conta. */
export function rankedAnswers<K extends string>(
  values: ReadonlyArray<K | null | undefined>,
): Array<{ id: K; count: number }> {
  const counts = new Map<K, number>();
  for (const id of values) if (id) counts.set(id, (counts.get(id) ?? 0) + 1);
  return [...counts].sort(([, a], [, b]) => b - a).map(([id, count]) => ({ id, count }));
}
