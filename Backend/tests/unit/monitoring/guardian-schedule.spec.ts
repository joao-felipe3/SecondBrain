import {
  activeWindows,
  DEFAULT_SCHEDULE,
  isActiveAt,
  type GuardianSchedule,
} from '@src/monitoring/rules/guardian-schedule.util';
import type { RoutineBlockData, RoutineKind } from '@src/routine/routine.util';

const TZ = 180;
/** Horário de Brasília. 21/12/2026 é uma segunda-feira. */
const at = (day: number, time: string) => new Date(`2026-12-${day}T${time}:00-03:00`);
const block = (
  kind: RoutineKind,
  start: number,
  hours: number,
  extra: Partial<RoutineBlockData> = {},
): RoutineBlockData => ({
  id: kind,
  name: kind,
  kind,
  daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
  startMinute: start * 60,
  durationMinutes: hours * 60,
  ...extra,
});
const active = (schedule: Partial<GuardianSchedule>, routine: RoutineBlockData[], now: Date) =>
  isActiveAt(activeWindows({ ...DEFAULT_SCHEDULE, ...schedule }, routine, now, TZ), now);

describe('horário do Guardião', () => {
  it('pela rotina: só nos blocos de trabalho e aula, respeitando a exceção do dia', () => {
    const routine = [
      block('work', 9, 3, { daysOfWeek: [1, 2, 3, 4, 5], exceptions: ['2026-12-22'] }),
      block('meal', 12, 1),
      block('class', 19, 2, { daysOfWeek: [1] }),
    ];
    expect(active({}, routine, at(21, '09:00'))).toBe(true);
    expect(active({}, routine, at(21, '12:00'))).toBe(false);
    expect(active({}, routine, at(21, '20:59'))).toBe(true);
    expect(active({}, routine, at(22, '10:00'))).toBe(false);
    expect(active({}, routine, at(26, '10:00'))).toBe(false);
  });

  it('sem trabalho nem aula na rotina, só o sono fica em silêncio', () => {
    const routine = [block('sleep', 23, 8), block('meal', 12, 1)];
    expect(active({}, routine, at(21, '12:30'))).toBe(true);
    expect(active({}, routine, at(21, '23:30'))).toBe(false);
    expect(active({}, routine, at(21, '06:59'))).toBe(false);
    expect(active({}, [], at(21, '08:00'))).toBe(true);
    expect(active({}, [], at(21, '02:00'))).toBe(false);
  });

  it('quem dorme depois da meia-noite continua acordado à 1h', () => {
    const routine = [block('sleep', 2, 8)];
    expect(active({}, routine, at(21, '01:00'))).toBe(true);
    expect(active({}, routine, at(21, '03:00'))).toBe(false);
  });

  it('horário próprio atravessa a meia-noite a partir do dia em que começa', () => {
    const night = { mode: 'custom', daysOfWeek: [1], startMinute: 22 * 60, endMinute: 60 } as const;
    expect(active({ ...night, daysOfWeek: [1] }, [], at(21, '23:00'))).toBe(true);
    expect(active({ ...night, daysOfWeek: [1] }, [], at(22, '00:59'))).toBe(true);
    expect(active({ ...night, daysOfWeek: [1] }, [], at(22, '23:00'))).toBe(false);
    expect(active({ ...night, daysOfWeek: [1] }, [], at(21, '00:30'))).toBe(false);
  });

  it('começo e fim iguais valem o dia inteiro, e "a qualquer hora" não tem janelas', () => {
    const day = { mode: 'custom', daysOfWeek: [1], startMinute: 0, endMinute: 0 } as const;
    expect(active({ ...day, daysOfWeek: [1] }, [], at(21, '23:59'))).toBe(true);
    expect(active({ ...day, daysOfWeek: [1] }, [], at(22, '00:00'))).toBe(false);
    expect(activeWindows({ ...DEFAULT_SCHEDULE, mode: 'always' }, [], at(21, '03:00'), TZ)).toBeNull();
  });
});
