export interface SleepBlockInput {
  daysOfWeek: number[];
  startMinute: number;
  durationMinutes: number;
}

export interface QuietHoursSettingsInput {
  quietHoursUseRoutineSleep?: boolean;
  quietHoursStart?: number;
  quietHoursEnd?: number;
}

/** Verifica se `minute` (0..1439) está dentro de `[start, end)`, tratando virada da meia-noite. */
export function isMinuteInWindow(minute: number, start: number, end: number): boolean {
  const m = ((minute % 1440) + 1440) % 1440;
  const s = ((start % 1440) + 1440) % 1440;
  const e = ((end % 1440) + 1440) % 1440;
  if (s === e) return false;
  if (s < e) return m >= s && m < e;
  return m >= s || m < e;
}

/**
 * Avalia se o instante `now` cai em Quiet Hours:
 * - Se `quietHoursUseRoutineSleep` estiver ativo e houver blocos `sleep` na rotina, usa-os;
 * - Caso contrário, usa a faixa manual `quietHoursStart`..`quietHoursEnd`.
 */
export function isInQuietHours(params: {
  now?: Date;
  tzOffsetMinutes?: number;
  settings: QuietHoursSettingsInput;
  sleepBlocks?: SleepBlockInput[];
}): boolean {
  const now = params.now ?? new Date();
  const tzOffsetMs = (params.tzOffsetMinutes ?? 0) * 60_000;
  const local = new Date(now.getTime() + tzOffsetMs);
  const minuteOfDay = local.getUTCHours() * 60 + local.getUTCMinutes();
  const dayOfWeek = local.getUTCDay();
  const prevDayOfWeek = (dayOfWeek + 6) % 7;

  const useRoutine = params.settings.quietHoursUseRoutineSleep !== false;
  const blocks = params.sleepBlocks ?? [];
  if (useRoutine && blocks.length > 0) {
    for (const block of blocks) {
      const start = block.startMinute;
      const dur = Math.max(0, block.durationMinutes);
      const end = start + dur;
      if (block.daysOfWeek.includes(dayOfWeek)) {
        if (end <= 1440 && minuteOfDay >= start && minuteOfDay < end) return true;
        if (end > 1440 && minuteOfDay >= start) return true;
      }
      if (end > 1440 && block.daysOfWeek.includes(prevDayOfWeek)) {
        const overflow = end - 1440;
        if (minuteOfDay < overflow) return true;
      }
    }
    return false;
  }

  const start = params.settings.quietHoursStart ?? 22 * 60;
  const end = params.settings.quietHoursEnd ?? 7 * 60;
  return isMinuteInWindow(minuteOfDay, start, end);
}
