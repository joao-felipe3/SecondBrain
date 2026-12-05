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

export function addMonths(date: Date, months: number): Date {
  const next = new Date(date);
  next.setUTCMonth(next.getUTCMonth() + months);
  return next;
}
