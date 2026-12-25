// "Volta depois de sumir" (Fase 17B, item 23): os dias em que o app não foi aberto não tiram vida.
import type { AbsentDays, DaySpan } from '../../shared/absence/absence.util';
import { addDays, diffDays } from './game-days.util';

/** Dias inteiros sem abrir o app para a volta ser tratada como volta. */
export const COMEBACK_AFTER_DAYS = 3;

/** Os dias entre a última visita e hoje, se já bastam para ser um sumiço. */
export function unusedGap(lastVisitDay: unknown, today: string): DaySpan | null {
  if (typeof lastVisitDay !== 'string') return null;
  if (diffDays(lastVisitDay, today) - 1 < COMEBACK_AFTER_DAYS) return null;
  return { from: addDays(lastVisitDay, 1), to: addDays(today, -1) };
}

/** O acerto pode rodar antes de a visita ser registrada: o sumiço que ela vai marcar já vale. */
export function withUnusedGap(absent: AbsentDays, lastVisitDay: unknown, today: string): AbsentDays {
  const gap = unusedGap(lastVisitDay, today);
  return gap ? absent.with(gap) : absent;
}
