// Relógio de bolso do dia: um mostrador de 12 horas de verdade, com um aro mostrando o que vem pela frente.
// Geometria pura para o SVG.
import type { DayWindow } from '~/composables/utils/dayAllocation';

/** Graus do ponteiro das horas, a partir do topo. */
export const hourAngle = (minute: number): number => (minute % 720) / 2;
export const minuteAngle = (minute: number): number => (minute % 60) * 6;

export function dialPoint(angle: number, radius: number, center = 50): { x: number; y: number } {
  const rad = ((angle - 90) * Math.PI) / 180;
  return {
    x: Math.round((center + radius * Math.cos(rad)) * 100) / 100,
    y: Math.round((center + radius * Math.sin(rad)) * 100) / 100,
  };
}

/**
 * O trecho de um período que ainda está nas próximas 12 horas, como arco sob o ponteiro das horas; vazio se não há o
 * que desenhar. Fecha um pouco antes da volta inteira, para o começo continuar visível.
 */
export function aheadArc(start: number, end: number, now: number, radius: number): string {
  const from = Math.max(start, now);
  const to = Math.min(end, now + 710);
  if (to - from < 2) return '';
  const a = dialPoint(hourAngle(from), radius);
  const b = dialPoint(hourAngle(from) + (to - from) / 2, radius);
  return `M ${a.x} ${a.y} A ${radius} ${radius} 0 ${to - from > 360 ? 1 : 0} 1 ${b.x} ${b.y}`;
}

/** Tempo livre que ainda resta no dia, a partir de `minute`. */
export function freeLeft(windows: DayWindow[], minute: number): number {
  return windows.reduce((sum, w) => sum + Math.max(0, w.end - Math.max(minute, w.start)), 0);
}

/** 150 -> "2h30"; 45 -> "45min". */
export function shortHours(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}min`;
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}
