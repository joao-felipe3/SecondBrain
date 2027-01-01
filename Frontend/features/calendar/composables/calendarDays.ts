// Calendário da guilda: contas puras de dias, grade do mês, semana e marcas de cada dia.
// Um "dia" é sempre o texto AAAA-MM-DD (dia de calendário), nunca um instante: assim o mesmo prazo cai
// no mesmo quadrado em qualquer fuso e as comparações são simples (texto ordena como data).
import { priorityBucket } from '~/composables/utils/taskFilters';
import { clock } from '~/composables/utils/dayAllocation';
import { isRecurringTemplate } from '~/composables/utils/dayPlan';
import type { DueItem } from '~/composables/utils/dueItems';
import { isPutAway } from '~/composables/utils/taskShelf';
import { isWaiting } from '~/composables/utils/waiting';

import {
  addDays,
  dayKey,
  dayToDate,
  dayToDeadline,
  deadlineDay,
  type DayKey,
} from '~/composables/utils/dayKeys';
import type { CommitmentRepeat } from '~/features/calendar/composables/commitmentRepeat';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

// Os ajudantes de dia moraram aqui; seguem exportados para quem já importa daqui.
export { addDays, dayKey, dayToDate, dayToDeadline, deadlineDay, type DayKey };

export const WEEKDAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;
export const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

const pad = (n: number) => String(n).padStart(2, '0');

/** Dia local de uma data. */
/** Primeiro dia do mês que contém o dia dado, deslocado em `delta` meses. */
export function shiftMonth(key: DayKey, delta: number): DayKey {
  const date = dayToDate(key);
  return dayKey(new Date(date.getFullYear(), date.getMonth() + delta, 1, 12));
}

export interface CalendarCell {
  key: DayKey;
  dayNumber: number;
  /** dia do mês mostrado (os vizinhos da grade aparecem esmaecidos) */
  inMonth: boolean;
  isToday: boolean;
  weekday: number;
}

function cell(key: DayKey, month: number, today: DayKey): CalendarCell {
  const date = dayToDate(key);
  return {
    key,
    dayNumber: date.getDate(),
    inMonth: date.getMonth() === month,
    isToday: key === today,
    weekday: date.getDay(),
  };
}

/** Grade do mês com semanas de domingo a sábado, sempre 6 linhas (42 dias) para o quadro não mudar de altura. */
export function buildMonthGrid(key: DayKey, today: DayKey): CalendarCell[] {
  const ref = dayToDate(key);
  const first = new Date(ref.getFullYear(), ref.getMonth(), 1, 12);
  const start = addDays(dayKey(first), -first.getDay());
  return Array.from({ length: 42 }, (_, i) => cell(addDays(start, i), ref.getMonth(), today));
}

/** A semana (domingo a sábado) que contém o dia dado. */
export function buildWeek(key: DayKey, today: DayKey): CalendarCell[] {
  const ref = dayToDate(key);
  const start = addDays(key, -ref.getDay());
  return Array.from({ length: 7 }, (_, i) => cell(addDays(start, i), ref.getMonth(), today));
}

export function monthTitle(key: DayKey): string {
  const date = dayToDate(key);
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** "13 a 19 de dezembro 2026" ou, na virada de mês, "28 nov a 4 dez 2026". */
export function weekTitle(cells: CalendarCell[]): string {
  const first = dayToDate(cells[0]!.key);
  const last = dayToDate(cells[cells.length - 1]!.key);
  if (first.getMonth() === last.getMonth()) {
    return `${first.getDate()} a ${last.getDate()} de ${MONTHS[last.getMonth()]!.toLowerCase()} ${last.getFullYear()}`;
  }
  const short = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()]!.slice(0, 3).toLowerCase()}`;
  return `${short(first)} a ${short(last)} ${last.getFullYear()}`;
}

/** "Domingo, 12 de dezembro" */
export function longDayLabel(key: DayKey): string {
  const label = dayToDate(key).toLocaleDateString('pt-BR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export type CalendarItemKind =
  'task' | 'habit' | 'commitment' | 'due' | 'deadline' | 'wave-start' | 'wave-end';

/** Compromisso com hora, no relógio de parede do dia. Numa série, vem um por dia em que acontece. */
export interface Commitment {
  /** O do registro: as ocorrências de uma série têm o mesmo. */
  id: string;
  name: string;
  date: DayKey;
  startMinute: number;
  durationMinutes: number;
  place: string | null;
  note: string | null;
  /** Quantos minutos antes avisar; `null`: não avisa. */
  noticeMinutes: number | null;
  repeat: CommitmentRepeat | null;
  /** O primeiro dia da série; sem repetição, o próprio dia. */
  startsOn: DayKey;
  /** Dias da série apagados ou mudados à parte. */
  exceptions: DayKey[];
}

export interface CalendarItem {
  /** único na tela: id da tarefa, ou chave composta para prazos e ondas */
  id: string;
  kind: CalendarItemKind;
  day: DayKey;
  title: string;
  /** cor do projeto */
  color?: string;
  projectId?: string;
  projectName?: string;
  priority?: 'high' | 'medium' | 'low';
  done?: boolean;
  /** tarefa de origem (só para os tipos `task` e `habit`) */
  task?: TaskLike | null;
  /** só para o tipo `commitment` */
  commitment?: Commitment;
  /** só para o tipo `due`: o registro que vence */
  due?: DueItem;
}

/** Os que abrem um cartão ao clicar; prazos de projeto e ondas só informam. */
export const opensCard = ({ kind }: CalendarItem) =>
  kind === 'task' || kind === 'habit' || kind === 'commitment' || kind === 'due';

export interface CalendarWave {
  projectId: string;
  projectName: string;
  color: string;
  waveNumber: number;
  startDate: string;
  endDate: string;
  status: 'planned' | 'active' | 'completed';
}

const idOf = (entity: { _id?: unknown; id?: unknown } | null | undefined): string =>
  String(entity?._id ?? entity?.id ?? '');

export function taskItems(tasks: TaskLike[], projects: Project[]): CalendarItem[] {
  const byId = new Map(projects.map((p) => [idOf(p), p]));
  const items: CalendarItem[] = [];
  for (const task of tasks) {
    // a que espera por alguém não vence: aparece no dia de cobrar
    const waiting = isWaiting(task);
    const day = waiting ? (task.waiting?.followUpOn ?? null) : deadlineDay(task?.deadline);
    if (!day || isPutAway(task) || isRecurringTemplate(task)) continue;
    const project = byId.get(String(task?.project ?? ''));
    items.push({
      id: idOf(task),
      kind: task.microTaskType === 'habit' ? 'habit' : 'task',
      day,
      title: `${waiting ? `Cobrar ${task.waiting?.for}: ` : ''}${task.name ?? 'Sem nome'}`,
      color: project?.color,
      projectId: project ? idOf(project) : undefined,
      projectName: project?.name,
      priority: priorityBucket(task.priority),
      done: task.isConcluded === true || task.status === 'done',
      task,
    });
  }
  return items;
}

/** "14:00 às 15:00" */
export const commitmentHours = ({
  startMinute,
  durationMinutes,
}: Pick<Commitment, 'startMinute' | 'durationMinutes'>) =>
  `${clock(startMinute)} às ${clock(startMinute + durationMinutes)}`;

/** "14:00 às 15:00 · Rua das Flores, 10" */
export const commitmentDetails = (commitment: Commitment) =>
  [commitmentHours(commitment), commitment.place].filter(Boolean).join(' · ');

export function commitmentItems(commitments: Commitment[]): CalendarItem[] {
  return commitments.map((commitment) => ({
    id: `commitment:${commitment.id}:${commitment.date}`,
    kind: 'commitment',
    day: commitment.date,
    title: `${clock(commitment.startMinute)} ${commitment.name}`,
    commitment,
  }));
}

/** Vencimentos em aberto, no dia em que vencem. Só o próximo de cada um: a repetição não enche os meses. */
export const dueCalendarItems = (items: readonly DueItem[]): CalendarItem[] =>
  items
    .filter((due) => !due.closed)
    .map((due) => ({
      id: `due:${due.id}`,
      kind: 'due',
      day: due.dueOn,
      title: `Vence: ${due.name}`,
      due,
    }));

/** Prazo final dos projetos em andamento (os encerrados não entram: seriam só ruído). */
export function projectDeadlineItems(projects: Project[]): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const project of projects) {
    if (project?.status === 'completed' || project?.status === 'archived') continue;
    const day = deadlineDay(project?.deadline);
    if (!day) continue;
    items.push({
      id: `deadline:${idOf(project)}`,
      kind: 'deadline',
      day,
      title: `Prazo final: ${project.name}`,
      color: project.color,
      projectId: idOf(project),
      projectName: project.name,
    });
  }
  return items;
}

/** Começo e fim de cada onda, como duas marcas. */
export function waveItems(waves: CalendarWave[]): CalendarItem[] {
  const items: CalendarItem[] = [];
  for (const wave of waves) {
    for (const edge of ['start', 'end'] as const) {
      const day = deadlineDay(edge === 'start' ? wave.startDate : wave.endDate);
      if (!day) continue;
      items.push({
        id: `wave:${wave.projectId}:${wave.waveNumber}:${edge}`,
        kind: edge === 'start' ? 'wave-start' : 'wave-end',
        day,
        title: `${edge === 'start' ? 'Começa' : 'Termina'} a onda ${wave.waveNumber}: ${wave.projectName}`,
        color: wave.color,
        projectId: wave.projectId,
        projectName: wave.projectName,
      });
    }
  }
  return items;
}

const PRIORITY_RANK = { high: 0, medium: 1, low: 2 } as const;

/** Prazos e ondas primeiro, depois os compromissos na ordem do relógio, tarefas abertas por prioridade, hábitos e, por último, as feitas. */
function itemRank(item: CalendarItem): number {
  if (item.kind === 'deadline') return 0;
  if (item.kind === 'wave-end') return 1;
  if (item.kind === 'wave-start') return 2;
  if (item.due) return 2.05;
  if (item.commitment) return 2.1 + item.commitment.startMinute / 10_000;
  if (item.done) return 10 + (item.kind === 'habit' ? 1 : 0);
  if (item.kind === 'habit') return 6;
  return 3 + PRIORITY_RANK[item.priority ?? 'low'] * 0.1;
}

export function groupByDay(items: CalendarItem[]): Map<DayKey, CalendarItem[]> {
  const groups = new Map<DayKey, CalendarItem[]>();
  for (const item of items) {
    const list = groups.get(item.day);
    if (list) list.push(item);
    else groups.set(item.day, [item]);
  }
  for (const list of groups.values()) {
    list.sort((a, b) => itemRank(a) - itemRank(b) || a.title.localeCompare(b.title, 'pt-BR'));
  }
  return groups;
}

/** Primeiro e último dia da grade visível: o período que as ondas precisam cobrir. */
export function visibleRange(
  key: DayKey,
  view: 'month' | 'week',
  today: DayKey,
): { from: DayKey; to: DayKey } {
  const cells = view === 'month' ? buildMonthGrid(key, today) : buildWeek(key, today);
  return { from: cells[0]!.key, to: cells[cells.length - 1]!.key };
}

/** Hoje e os próximos `count - 1` dias, para a lista da agenda. */
export function agendaDays(from: DayKey, count = 8): DayKey[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}
