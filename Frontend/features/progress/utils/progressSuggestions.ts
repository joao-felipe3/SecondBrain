// Sugestões de progresso (Fase 15A, item 7): o que o app percebeu e a pessoa confirma no "Encerrar o dia".
export interface ProgressSuggestionView {
  id: string;
  /** Todas as que viram o mesmo trabalho; respondem juntas. */
  ids?: string[];
  kind: 'session' | 'step' | 'task';
  source: string;
  task: { id: string; name: string };
  dayKey: string;
  step: string | null;
  startedAt: string | null;
  endedAt: string | null;
  minutes: number | null;
  confidence: number;
  reason: string;
}

/** O que uma regra automática registrou sozinha. */
export type AutomaticEntry = Pick<
  ProgressSuggestionView,
  'id' | 'kind' | 'task' | 'dayKey' | 'step' | 'startedAt' | 'endedAt' | 'minutes'
>;

export const idsOf = (item: ProgressSuggestionView): string[] => item.ids ?? [item.id];

/** A certeza em palavras: um número faria a pessoa conferir a conta. */
export const confidenceText = (value: number): string =>
  value >= 0.75 ? 'quase certo' : value >= 0.5 ? 'provável' : 'talvez';

const pad = (n: number) => String(n).padStart(2, '0');

/** "HH:MM" no relógio de quem usa, no formato do campo de horário. */
export const timeOf = (iso: string | null): string => {
  if (!iso) return '';
  const at = new Date(iso);
  return `${pad(at.getHours())}:${pad(at.getMinutes())}`;
};

export function suggestionText(item: AutomaticEntry, day: string): string {
  const [, month, date] = item.dayKey.split('-');
  const when = item.dayKey === day ? '' : `${date}/${month}, `;
  if (item.kind === 'step') return `${when}passo feito: ${item.step}`;
  if (item.kind === 'task') return `${when}tarefa concluída`;
  return `${when}${timeOf(item.startedAt)} às ${timeOf(item.endedAt)} · ${item.minutes} min`;
}

/**
 * O horário digitado, no dia em que a sessão começou. Fim antes do começo passa da meia-noite. O lado que não mudou
 * guarda os segundos originais; `null` quando falta um dos dois.
 */
export function editedRange(
  item: ProgressSuggestionView,
  start: string,
  end: string,
): { startedAt: string; endedAt: string } | null {
  if (!item.startedAt || !item.endedAt || !start || !end) return null;
  const sameStart = start === timeOf(item.startedAt);
  if (sameStart && end === timeOf(item.endedAt)) {
    return { startedAt: item.startedAt, endedAt: item.endedAt };
  }
  const at = (time: string) => {
    const [hours, minutes] = time.split(':').map(Number);
    const date = new Date(item.startedAt!);
    date.setHours(hours!, minutes!, 0, 0);
    return date;
  };
  const from = sameStart ? new Date(item.startedAt) : at(start);
  const to = at(end);
  if (to <= from) to.setDate(to.getDate() + 1);
  return { startedAt: from.toISOString(), endedAt: to.toISOString() };
}
