// Regras dos lembretes (sem tela e sem timer): quais tarefas avisar hoje pelo prazo e quando a pessoa está parada. O
// prazo é só uma data, então o aviso é por dia, a partir de uma hora configurada (no dia do prazo ou na véspera).
import { addDays, type DayKey } from '~/composables/utils/dayKeys';
import { isTaskDone, taskDayKey } from '~/composables/utils/taskDates';
import { isWaiting } from '~/composables/utils/waiting';

export interface DeadlineReminder {
  task: any;
  /** O prazo da tarefa (dia), para a chave de "já avisado". */
  deadlineDay: DayKey;
  /** `today`: vence hoje; `tomorrow`: vence amanhã (aviso na véspera). */
  when: 'today' | 'tomorrow';
}

const isReminderTask = (task: any) =>
  Boolean(task?._id) &&
  !isTaskDone(task) &&
  // guardada ou arquivada no "Encerrar o dia": sem aviso até voltar para o jogo
  !task?.shelf &&
  !(Boolean(task?.recurringRule) && task?.isRecurringInstance === false && !task?.parentRecurringId);

/**
 * Tarefas a avisar agora: abertas, cujo dia de aviso (prazo menos `leadDays`) é hoje, e só a partir de `hour`.
 * Antes da hora, depois do dia e tarefas sem prazo não entram.
 *
 * Um hábito com lembrete próprio (`habitReminder`) ignora o geral: avisa no dia, na hora dele, ou não avisa. Com o aviso
 * geral desligado (`generalOn` falso), só esses entram.
 */
export function dueReminders(
  tasks: any[],
  today: DayKey,
  currentHour: number,
  hour: number,
  leadDays: number,
  generalOn = true,
): DeadlineReminder[] {
  const result: DeadlineReminder[] = [];
  for (const task of tasks || []) {
    if (!isReminderTask(task)) continue;
    const own = task.habitReminder;
    if (own ? !own.enabled : !generalOn) continue;
    if (currentHour < (own?.hour ?? hour)) continue;
    const lead = own ? 0 : leadDays;
    const deadlineDay = taskDayKey(task);
    if (!deadlineDay || addDays(deadlineDay, -lead) !== today) continue;
    result.push({ task, deadlineDay, when: lead > 0 ? 'tomorrow' : 'today' });
  }
  return result;
}

/** As que esperam por alguém e têm o dia de cobrar hoje, a partir de `hour`. Vale o liga e desliga do aviso de prazo. */
export function followUpReminders(
  tasks: any[],
  today: DayKey,
  currentHour: number,
  hour: number,
): any[] {
  if (currentHour < hour) return [];
  return (tasks || []).filter(
    (task) => task?._id && isWaiting(task) && task.waiting?.followUpOn === today,
  );
}

const countText = (count: number, day: string) =>
  count === 1 ? `1 missão vence ${day}` : `${count} missões vencem ${day}`;

/** O aviso do modo privado: quantas vencem, sem dizer quais. */
export function deadlineCount(due: Array<Pick<DeadlineReminder, 'when'>>): string {
  const today = due.filter(({ when }) => when === 'today').length;
  const tomorrow = due.length - today;
  return `${[today && countText(today, 'hoje'), tomorrow && countText(tomorrow, 'amanhã')]
    .filter(Boolean)
    .join(' e ')}.`;
}

/** Parada há `idleMinutes` ou mais, e ainda sem ter sido avisada neste período parado. */
export function idleDue(
  lastActivityMs: number,
  nowMs: number,
  idleMinutes: number,
  alreadyNudged: boolean,
): boolean {
  return !alreadyNudged && idleMinutes > 0 && nowMs - lastActivityMs >= idleMinutes * 60_000;
}
