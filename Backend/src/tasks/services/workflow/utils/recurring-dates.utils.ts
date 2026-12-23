/**
 * Base dos utilitários de recorrência: só datas, sem importar nenhum outro `recurring-*`. Os demais arquivos importam
 * daqui, e `recurring.utils.ts` reexporta tudo. Antes as datas moravam em `recurring.utils.ts`, que reexporta os
 * outros, e os outros importavam de volta dele: um ciclo (B-08 da Fase 7).
 */

export function toDateKey(date: Date): string {
  const normalized = new Date(date);
  const year = normalized.getUTCFullYear();
  const month = String(normalized.getUTCMonth() + 1).padStart(2, '0');
  const day = String(normalized.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next;
}

/** Soma meses caindo em `day`; num mês sem esse dia, cai no último (31/01 + 1 mês = 28/02, não 03/03). */
export function addMonths(date: Date, months: number, day: number = date.getUTCDate()): Date {
  const next = new Date(date);
  next.setUTCDate(1);
  next.setUTCMonth(next.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(next.getUTCFullYear(), next.getUTCMonth() + 1, 0)).getUTCDate();
  next.setUTCDate(Math.min(day, lastDay));
  return next;
}

/** O dia de hoje no fuso do servidor, no formato de `toDateKey`. */
export function todayDateKey(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${String(now.getDate()).padStart(2, '0')}`;
}
