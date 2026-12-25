// Resumo do mês (Fase 17B, item 26; dados de GET /evolution/month). Mostra o mês e o anterior lado a lado, sem dizer se foi
// bom ou ruim.
import { addDays } from '~/composables/utils/dayKeys';
import { clock, plural, type RankedRow } from '~/features/evolution/utils/evolution';

export interface MonthTotals {
  /** Minutos registrados. */
  minutes: number;
  tasks: number;
  routine: number;
}

export interface EvolutionMonthView {
  month: string;
  from: string;
  to: string;
  running: boolean;
  firstMonth: string | null;
  thisMonth: string;
  now: MonthTotals;
  before: (MonthTotals & { month: string; from: string; to: string }) | null;
  projects: Array<{
    id: string | null;
    name: string | null;
    minutes: number;
    minutesBefore: number | null;
    done: string[];
  }>;
  /** Vazio enquanto nada tem área da vida. */
  areas?: Array<{
    id: string | null;
    name: string | null;
    minutes: number;
    minutesBefore: number | null;
    /** Tudo o que foi concluído, com a rotina. */
    tasks: number;
  }>;
}

const dateOf = (month: string) => new Date(`${month}-15T12:00:00`);
/** "dezembro" */
export const monthName = (month: string): string =>
  dateOf(month).toLocaleDateString('pt-BR', { month: 'long' });
/** "dezembro de 2026" */
export const monthTitle = (month: string): string =>
  dateOf(month).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

/** O mês `steps` depois (ou antes) deste. */
export function monthShift(month: string, steps: 1 | -1): string {
  const day = steps === 1 ? addDays(`${month}-28`, 7) : addDays(`${month}-01`, -1);
  return day.slice(0, 7);
}

export const isEmptyMonth = ({ now }: EvolutionMonthView): boolean =>
  !now.minutes && !now.tasks && !now.routine;

/** Com o que o mês está sendo comparado; vazio quando não há. */
export function comparedWith({ running, before }: EvolutionMonthView): string {
  if (!before) return '';
  const name = monthName(before.month);
  return running ? `“Antes” é ${name} até o dia ${Number(before.to.slice(8))}.` : `“Antes” é ${name}.`;
}

export function monthFinding(view: EvolutionMonthView): string {
  if (isEmptyMonth(view)) return '';
  const { minutes, tasks } = view.now;
  const time = `${clock(minutes)} de trabalho registrado`;
  const done = plural(tasks, 'missão concluída', 'missões concluídas');
  return `${view.running ? 'Até aqui, ' : ''}${time} e ${done}.`;
}

const MAX_ROWS = 6;

export function monthRows(view: EvolutionMonthView): RankedRow[] {
  const rows = view.projects.filter(({ minutes }) => minutes > 0);
  const kept = rows.length > MAX_ROWS ? rows.slice(0, MAX_ROWS - 1) : rows;
  const rest = rows.slice(kept.length);
  const sum = (key: 'minutes' | 'minutesBefore') =>
    rest.reduce((total, row) => total + (row[key] ?? 0), 0);
  const parts = kept.map(({ id, name, minutes, minutesBefore }) => ({
    key: id ?? 'none',
    name: name ?? 'Sem projeto',
    minutes,
    before: minutesBefore,
  }));
  if (rest.length) {
    parts.push({
      key: 'rest',
      name: `Outros ${rest.length}`,
      minutes: sum('minutes'),
      before: view.before && sum('minutesBefore'),
    });
  }
  return parts.map(({ key, name, minutes, before }) => ({
    key,
    name,
    value: minutes,
    text: before === null ? clock(minutes) : `${clock(minutes)} · antes ${clock(before)}`,
    detail: before === null ? clock(minutes) : `${clock(minutes)}. Antes: ${clock(before)}`,
  }));
}

/** O mês por área: o tempo, e quantas coisas foram concluídas (muitos hábitos não têm tempo marcado). */
export const areaRows = ({ areas = [] }: EvolutionMonthView): RankedRow[] =>
  areas.map(({ id, name, minutes, minutesBefore, tasks }) => {
    const done = tasks ? plural(tasks, 'concluída', 'concluídas') : '';
    const before = minutesBefore === null ? '' : `antes ${clock(minutesBefore)}`;
    return {
      key: id ?? 'none',
      name: name ?? 'Sem área',
      value: minutes,
      text: [clock(minutes), done, before].filter(Boolean).join(' · '),
      detail: [clock(minutes), done, before].filter(Boolean).join('\n'),
    };
  });
