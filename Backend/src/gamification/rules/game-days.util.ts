// Dias locais do jogo. O servidor nunca decide sozinho o fuso: usa o `tzOffsetMinutes` que o cliente mandou
// (`Date#getTimezoneOffset()`, Brasil = 180), guardado no estado do personagem.

const DAY_MS = 24 * 60 * 60 * 1000;
const pad = (n: number) => String(n).padStart(2, '0');
const keyOfUtc = (date: Date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const noonUtc = (key: string) => Date.parse(`${key}T12:00:00.000Z`);

export const DAY_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Fuso aceito: de -14 h a +14 h; fora disso (ou inválido) vale 0. */
export function normalizeTzOffset(value: unknown): number {
  const n = Number(value);
  if (!Number.isInteger(n) || n < -840 || n > 840) return 0;
  return n;
}

/** Dia local (AAAA-MM-DD) de um instante. */
export function localDayKey(instant: Date | string | number, tzOffsetMinutes: number): string {
  const date = new Date(instant);
  const time = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  return keyOfUtc(new Date(time - normalizeTzOffset(tzOffsetMinutes) * 60_000));
}

export function addDays(key: string, days: number): string {
  return keyOfUtc(new Date(noonUtc(key) + days * DAY_MS));
}

export function diffDays(from: string, to: string): number {
  return Math.round((noonUtc(to) - noonUtc(from)) / DAY_MS);
}

/**
 * Dia de calendário de um prazo. Prazo à meia-noite UTC é um dia de calendário (formato antigo, da IA e das ondas); os
 * demais são instantes e valem o dia local (mesma regra do plano do dia).
 */
export function deadlineDay(value: unknown, tzOffsetMinutes: number): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value as string | number | Date);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0) {
    return keyOfUtc(date);
  }
  return localDayKey(date, tzOffsetMinutes);
}

/** Meio-dia UTC de um dia local (instante estável para lançamentos "do dia"). */
export const noonOf = (dayKey: string) => new Date(noonUtc(dayKey));

/** Mês (AAAA-MM) de um dia local. */
export const monthOf = (dayKey: string) => dayKey.slice(0, 7);
