import { localDayKey, normalizeTzOffset } from '../../gamification/rules/game-days.util';
import {
  addDays,
  dayBounds,
  segmentsAround,
  type RoutineBlockData,
  type RoutineKind,
} from '../../routine/routine.util';

/** Quando o Guardião pode intervir (Fase 13, item 8). Fora disso ele só conta o tempo, em silêncio. */
export const SCHEDULE_MODES = ['routine', 'custom', 'always'] as const;
export type ScheduleMode = (typeof SCHEDULE_MODES)[number];

export interface GuardianSchedule {
  mode: ScheduleMode;
  /** Só no modo `custom`: 0 (domingo) a 6 (sábado), o dia em que a janela começa. */
  daysOfWeek: number[];
  /** Minutos desde a meia-noite. Fim antes do começo atravessa a noite; iguais valem o dia inteiro. */
  startMinute: number;
  endMinute: number;
}

export const DEFAULT_SCHEDULE: GuardianSchedule = {
  mode: 'routine',
  daysOfWeek: [1, 2, 3, 4, 5],
  startMinute: 9 * 60,
  endMinute: 18 * 60,
};

/** Instantes em ms, para o cliente comparar com o relógio sem saber de rotina, exceção ou fuso. */
export interface ActiveWindow {
  startsAt: number;
  endsAt: number;
}

const WORK_KINDS: readonly RoutineKind[] = ['work', 'class'];

/** As janelas de ontem a amanhã, ou `null` quando vale a qualquer hora. */
export function activeWindows(
  schedule: GuardianSchedule,
  routine: RoutineBlockData[],
  now: Date,
  tzOffsetMinutes: number,
): ActiveWindow[] | null {
  if (schedule.mode === 'always') return null;
  const tz = normalizeTzOffset(tzOffsetMinutes);
  const today = localDayKey(now, tz);
  const midnight = Date.parse(`${today}T00:00:00.000Z`) + tz * 60_000;

  return minutesOf(schedule, routine, today).map(({ start, end }) => ({
    startsAt: midnight + start * 60_000,
    endsAt: midnight + end * 60_000,
  }));
}

function minutesOf(
  schedule: GuardianSchedule,
  routine: RoutineBlockData[],
  today: string,
): Array<{ start: number; end: number }> {
  if (schedule.mode === 'custom') {
    const { daysOfWeek, startMinute, endMinute } = schedule;
    const durationMinutes = (endMinute - startMinute + 1440) % 1440 || 1440;
    return segmentsAround(
      [{ id: 'custom', name: '', kind: 'work', daysOfWeek, startMinute, durationMinutes }],
      today,
    );
  }
  const work = routine.filter((block) => WORK_KINDS.includes(block.kind));
  if (work.length) return segmentsAround(work, today);
  // sem trabalho nem aula na rotina, só o sono fica de fora
  return [-1, 0, 1].map((offset) => {
    const { wake, bed } = dayBounds(segmentsAround(routine, addDays(today, offset)));
    return { start: offset * 1440 + wake, end: offset * 1440 + bed };
  });
}

export const isActiveAt = (windows: ActiveWindow[] | null, now: Date): boolean =>
  windows === null || windows.some((w) => now.getTime() >= w.startsAt && now.getTime() < w.endsAt);
