import type { AbsenceCalendar } from '@src/shared/absence/absence-calendar.service';
import { AbsentDays, type DaySpan } from '@src/shared/absence/absence.util';

/** Um calendário de ausência para quem só o consulta. O teste pode mexer em `spans` depois. */
export function absencesOf(spans: DaySpan[] = []): AbsenceCalendar {
  const days = async () => new AbsentDays(spans);
  return { away: days, excused: days } as unknown as AbsenceCalendar;
}
