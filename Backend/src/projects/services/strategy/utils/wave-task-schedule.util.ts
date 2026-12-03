// Prazos progressivos das tarefas de uma onda: em vez de todas no dia em que a onda começa, cada uma recebe o dia
// em que, pelo esforço acumulado, ela deve estar pronta. Prazo é só data (meio-dia UTC, o mesmo dia no Brasil).

const DAY_MS = 24 * 60 * 60 * 1000;

export interface ScheduleTaskInput {
  id: string;
  /** Esforço da tarefa em horas (mínimo de 15 minutos). */
  hours: number;
}

/** AAAA-MM-DD → instante do dia (meio-dia UTC). */
export function dayToDeadlineIso(day: string): string {
  return `${day}T12:00:00.000Z`;
}

export function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** Dia local do servidor (para "hoje"). */
export function localDay(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addDaysTo(day: string, days: number): string {
  return dayOf(new Date(Date.parse(dayToDeadlineIso(day)) + days * DAY_MS));
}

function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(dayToDeadlineIso(to)) - Date.parse(dayToDeadlineIso(from))) / DAY_MS);
}

/**
 * Distribui as tarefas, na ordem recebida, entre `startDay` e `endDay` (inclusive) pelo esforço acumulado.
 * Se a onda já terminou (`endDay` antes de `startDay`), tudo cai em `startDay`.
 */
export function spreadTaskDays(
  tasks: ScheduleTaskInput[],
  startDay: string,
  endDay: string,
): Map<string, string> {
  const result = new Map<string, string>();
  if (tasks.length === 0) return result;

  const availableDays = Math.max(1, diffDays(startDay, endDay) + 1);
  const efforts = tasks.map((t) => Math.max(0.25, Number(t.hours) || 0.25));
  const total = efforts.reduce((sum, h) => sum + h, 0);

  let cumulative = 0;
  tasks.forEach((task, index) => {
    cumulative += efforts[index];
    const offset = Math.min(
      availableDays - 1,
      Math.max(0, Math.ceil((cumulative / total) * availableDays) - 1),
    );
    result.set(task.id, addDaysTo(startDay, offset));
  });
  return result;
}

/** O começo efetivo: nunca antes de hoje, nunca antes do começo da onda. */
export function effectiveStartDay(waveStart: Date, now: Date): string {
  const wave = dayOf(waveStart);
  const today = localDay(now);
  return wave > today ? wave : today;
}
