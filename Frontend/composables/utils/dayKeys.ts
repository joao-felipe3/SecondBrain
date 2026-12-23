// Dias de calendário: um "dia" é o texto AAAA-MM-DD (dia local), nunca um instante. Assim o mesmo prazo cai no
// mesmo quadrado em qualquer fuso e comparar dias é comparar texto. Usado pelo calendário, pelo mural e pelas
// funções de prazo (`taskDates.ts`).

export type DayKey = string;

const pad = (n: number) => String(n).padStart(2, '0');

export function dayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Hoje, como dia local. */
export const todayKey = (now: Date = new Date()): DayKey => dayKey(now);

/** Data (meio-dia local, longe das viradas de horário de verão) de um dia. */
export function dayToDate(key: DayKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

export function addDays(key: DayKey, days: number): DayKey {
  const date = dayToDate(key);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

/**
 * Dia de calendário de um prazo guardado. Prazos gravados à meia-noite UTC (formato antigo, da IA e das
 * ondas) são dias de calendário: valem o dia UTC, senão cairiam um dia antes no Brasil. Os demais são
 * instantes escolhidos na tela e valem o dia local.
 */
export function deadlineDay(value: unknown): DayKey | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value as string | number | Date);
  if (Number.isNaN(date.getTime())) return null;
  const atUtcMidnight =
    date.getUTCHours() === 0 &&
    date.getUTCMinutes() === 0 &&
    date.getUTCSeconds() === 0 &&
    date.getUTCMilliseconds() === 0;
  if (atUtcMidnight) {
    return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
  }
  return dayKey(date);
}

/** Prazo a gravar ao escolher um dia: meio-dia local, que é o mesmo dia em qualquer fuso do Brasil. */
export function dayToDeadline(key: DayKey): string {
  return dayToDate(key).toISOString();
}
