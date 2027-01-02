// O painel "Meus hábitos" da Evolução: a grade das últimas quatro semanas e a ordem, com os que estão caindo no topo.
import { addDays } from '~/composables/utils/dayKeys';

export type HabitDayStatus = 'done' | 'skipped' | 'missed' | 'pending';

export interface HabitOverview {
  id: string;
  taskId: string | null;
  name: string;
  state?: 'active' | 'paused' | 'ended';
  currentStreak: number;
  aderencePercent: number;
  completedCount: number;
  missedCount: number;
  week?: { done: number; goal: number };
  days?: { day: string; status: HabitDayStatus }[];
}

export interface HabitRow {
  id: string;
  taskId: string | null;
  name: string;
  cells: { day: string; status: HabitDayStatus | 'none' }[];
  summary: string;
  streak: string;
  /** De 0 a 1; `null`: ainda não há o que julgar. */
  rate: number | null;
}

const SPAN = 28;

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function rowOf(habit: HabitOverview, today: string): HabitRow {
  const known = new Map((habit.days ?? []).map(({ day, status }) => [day, status]));
  const cells = Array.from({ length: SPAN }, (_, index) => {
    const day = addDays(today, index - SPAN + 1);
    return { day, status: known.get(day) ?? ('none' as const) };
  });
  const count = (status: HabitDayStatus) => cells.filter((cell) => cell.status === status).length;
  const row = { id: habit.id, taskId: habit.taskId, name: habit.name, cells };

  // a meta semanal conta semanas: os dias livres não são falha
  if (habit.week) {
    const judged = habit.completedCount + habit.missedCount > 0;
    return {
      ...row,
      summary: `${habit.week.done} de ${habit.week.goal} nesta semana`,
      streak: habit.currentStreak
        ? plural(habit.currentStreak, 'semana seguida', 'semanas seguidas')
        : '',
      rate: judged ? habit.aderencePercent / 100 : null,
    };
  }
  const done = count('done');
  const due = done + count('missed');
  return {
    ...row,
    summary: due ? `${done} de ${due} nas últimas 4 semanas` : 'Sem registro nas últimas 4 semanas',
    streak: habit.currentStreak ? plural(habit.currentStreak, 'seguida', 'seguidas') : '',
    rate: due ? done / due : null,
  };
}

/** Só os ativos. Quem cumpre menos vem primeiro; sem nada a julgar, por último. */
export function habitRows(habits: readonly HabitOverview[], today: string): HabitRow[] {
  return habits
    .filter((habit) => (habit.state ?? 'active') === 'active')
    .map((habit) => rowOf(habit, today))
    .sort((a, b) => (a.rate ?? 2) - (b.rate ?? 2) || a.name.localeCompare(b.name, 'pt-BR'));
}
