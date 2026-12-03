// Lembrete de hábitos que vencem hoje, pela notificação do navegador. Cada hábito é avisado no máximo uma vez por dia.
import {
  localDayKey,
  showBrowserNotification,
  type createDailyLog,
} from '~/composables/ui/browserNotify';

export interface DueHabit {
  _id?: string | null;
  name?: string | null;
}

/** Avisa os hábitos que ainda não foram avisados hoje e registra só os que a notificação realmente criou. */
export function notifyDueHabits(
  habits: DueHabit[],
  log: ReturnType<typeof createDailyLog>,
  silenced: boolean,
  day: string = localDayKey(),
): number {
  let sent = 0;
  for (const habit of habits) {
    const habitId = String(habit._id || '');
    if (!habitId || log.has(habitId)) continue;

    const created = showBrowserNotification({
      title: 'Lembrete de hábito',
      body: `${habit.name || 'Hábito'} vence hoje.`,
      tag: `habit-${habitId}-${day}`,
      silenced,
    });
    if (created) {
      log.add(habitId);
      sent += 1;
    }
  }
  return sent;
}
