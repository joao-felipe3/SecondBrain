// Textos dos ajustes da semana (Fase 15B, item 24), sem Vue.
import type { WeekFit, WeekProposal } from '~/composables/useWeekFit';
import { addDays, dayToDate } from '~/composables/utils/dayKeys';
import { duration } from '~/features/journal/utils/journal';
import { dayLabel } from '~/features/mirror/utils/load';

/** "hoje", "amanhã" ou "sexta, 26/12" */
export function whenLabel(day: string, today: string): string {
  if (day === today) return 'hoje';
  if (day === addDays(today, 1)) return 'amanhã';
  const weekday = dayToDate(day).toLocaleDateString('pt-BR', { weekday: 'long' });
  return `${weekday.replace('-feira', '')}, ${dayLabel(day)}`;
}

export const proposalTitle = (item: WeekProposal, today: string): string =>
  item.kind === 'move'
    ? `Passar “${item.name}” de ${whenLabel(item.from, today)} para ${whenLabel(item.to, today)}`
    : `Baixar a meta de ${item.name}, só nesta semana, de ${duration(item.from)} para ${duration(item.to)}`;

export function proposalReason(item: WeekProposal, today: string): string {
  const until = item.until === today ? 'Hoje' : `Até ${whenLabel(item.until, today)}`;
  const room =
    item.free > 0
      ? `${duration(item.free)} ${item.free === 60 ? 'livre' : 'livres'}`
      : 'nenhum tempo livre';
  const shortage = `${until} há ${duration(item.work)} de trabalho para ${room}.`;
  return item.kind === 'goal' ? `Faltam ${duration(item.missing)} da meta. ${shortage}` : shortage;
}

export const doneText = (item: WeekProposal, today: string): string =>
  item.kind === 'move'
    ? `“${item.name}” foi para ${whenLabel(item.to, today)}.`
    : `A meta de ${item.name} ficou em ${duration(item.to)} nesta semana.`;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** O que ficou fora da conta; vazio quando nada ficou. */
export function leftOutText({ undated, overdue }: Pick<WeekFit, 'undated' | 'overdue'>): string {
  const parts = [
    ...(undated ? [plural(undated, 'tarefa sem prazo', 'tarefas sem prazo')] : []),
    ...(overdue ? [plural(overdue, 'atrasada', 'atrasadas')] : []),
  ];
  return parts.length ? `Fora desta conta: ${parts.join(' e ')}.` : '';
}
