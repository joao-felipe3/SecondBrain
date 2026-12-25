// Prazos de tarefa por dia. A tarefa tem só data (sem horário), então "quando vence" é sempre o fim do dia local do
// prazo. Tudo que usa prazo (lembretes, risco, pontuação do dia, filtros) deve passar por aqui, nunca comparar
// instantes ou datas em UTC. O "hoje" é sempre um argumento (um `DayKey`), para os testes e para o `date` que o
// cliente manda aos endpoints. Quando houver horário (Fase 9), muda-se `dueMoment`.
import { dueAfterAbsence } from '~/composables/utils/absence';
import { addDays, dayToDate, deadlineDay, type DayKey } from '~/composables/utils/dayKeys';
import { isWaiting } from '~/composables/utils/waiting';
import type { MaybeTask } from '~/models/Task';

/** Dia (local) do prazo da tarefa, ou `null` sem prazo ou com prazo inválido. */
export function taskDayKey(task: MaybeTask): DayKey | null {
  return deadlineDay(task?.deadline);
}

/** O dia em que a tarefa vence de fato: o do prazo ou, se ele caiu numa ausência, o primeiro de volta. */
export function dueDay(task: MaybeTask): DayKey | null {
  const day = taskDayKey(task);
  return day && dueAfterAbsence(day);
}

/** Fim do dia local em que a tarefa vence (23:59:59.999), ou `null` sem prazo. */
export function dueMoment(task: MaybeTask): Date | null {
  const day = dueDay(task);
  if (!day) return null;
  const date = dayToDate(day);
  date.setHours(23, 59, 59, 999);
  return date;
}

/** Dias de calendário entre `today` e o dia em que ela vence: 0 = vence hoje, 1 = amanhã, -1 = venceu ontem. `null` sem prazo. */
export function daysUntilDue(task: MaybeTask, today: DayKey): number | null {
  const day = dueDay(task);
  if (!day) return null;
  // meio-dia local nos dois lados: a diferença é um número inteiro de dias mesmo na virada do horário de verão
  return Math.round((dayToDate(day).getTime() - dayToDate(today).getTime()) / 86_400_000);
}

export function isTaskDone(task: MaybeTask): boolean {
  return Boolean(task?.isConcluded) || task?.status === 'done';
}

/** Atrasada: o dia do prazo já passou (o próprio dia do prazo ainda não conta) e a tarefa não foi concluída nem espera por alguém. */
export function isOverdue(task: MaybeTask, today: DayKey): boolean {
  if (!task || isTaskDone(task) || isWaiting(task)) return false;
  const days = daysUntilDue(task, today);
  return days !== null && days < 0;
}

/** O prazo cai nos próximos `days` dias, contando hoje (days = 1 → só hoje; 7 → hoje e os 6 seguintes). */
export function dueWithin(task: MaybeTask, today: DayKey, days: number): boolean {
  const left = daysUntilDue(task, today);
  return left !== null && left >= 0 && left < days;
}

/** Último dia da janela `[today, today + days)`. */
export function windowEnd(today: DayKey, days: number): DayKey {
  return addDays(today, Math.max(0, days - 1));
}
