import { addDays, weekdayOf, type RoutineBlockData } from '../../routine/routine.util';

const MINUTE = 60_000;

export interface Occurrence {
  /** Dia local em que ela começa. */
  day: string;
  startedAt: Date;
  endedAt: Date;
}

/** As vezes em que o bloco acontece, dos dias `from` a `from + days - 1`, no relógio de quem usa. */
export function occurrencesOf(
  block: RoutineBlockData,
  from: string,
  days: number,
  tzOffsetMinutes: number,
): Occurrence[] {
  return Array.from({ length: days }, (_, i) => addDays(from, i))
    .filter((day) => block.daysOfWeek.includes(weekdayOf(day)) && !block.exceptions?.includes(day))
    .map((day) => {
      const start = Date.parse(`${day}T00:00:00.000Z`) + (tzOffsetMinutes + block.startMinute) * MINUTE;
      return {
        day,
        startedAt: new Date(start),
        endedAt: new Date(start + block.durationMinutes * MINUTE),
      };
    });
}

/** Minutos do horário cobertos por algum dos períodos; o que se repete conta uma vez. */
export function coveredMinutes(
  range: { startedAt: Date; endedAt: Date },
  seen: ReadonlyArray<{ startedAt: Date; endedAt: Date }>,
): number {
  let cursor = range.startedAt.getTime();
  let total = 0;
  for (const span of [...seen].sort((a, b) => +a.startedAt - +b.startedAt)) {
    const from = Math.max(cursor, span.startedAt.getTime());
    const to = Math.min(range.endedAt.getTime(), span.endedAt.getTime());
    if (to <= from) continue;
    total += to - from;
    cursor = to;
  }
  return Math.round(total / MINUTE);
}
