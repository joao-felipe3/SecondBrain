// O que uma missão mostra em uma linha, no celular: prazo em palavras, minutos e projeto (mural, agenda e saguão).
import { dayKey, dayToDate } from '~/composables/utils/dayKeys';
import { daysUntilDue, dueDay, isTaskDone, taskDayKey } from '~/composables/utils/taskDates';
import { followUpText, isWaiting, waitingText } from '~/composables/utils/waiting';
import type { TaskLike } from '~/models/Task';

const WEEKDAYS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

/** O prazo; em espera, de quem ela depende e quando cobrar. */
export function stateText(task: TaskLike, now = new Date()): string {
  if (!isWaiting(task)) return dueText(task, now);
  return [waitingText(task), followUpText(task, dayKey(now)).toLowerCase()].filter(Boolean).join(' · ');
}

/** "Hoje", "Amanhã", "Sexta" (até 6 dias), "14/01"; atrasada diz desde quando. */
export function dueText(task: TaskLike, now = new Date()): string {
  const day = taskDayKey(task);
  const left = daysUntilDue(task, dayKey(now));
  if (!day || left === null) return 'Sem prazo';
  const date = dayToDate(day);
  const short = `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}`;
  if (left < 0) return isTaskDone(task) ? short : left === -1 ? 'Venceu ontem' : `Venceu em ${short}`;
  if (left === 0) return 'Hoje';
  if (left === 1) return 'Amanhã';
  // caiu numa ausência: o dia da semana seria o do prazo, e ela só vence na volta
  return left < 7 && dueDay(task) === day ? WEEKDAYS[date.getDay()]! : short;
}

/** 52 min · 1h30 · 4h; vazio sem estimativa. */
export function minutesText(minutes: unknown): string {
  const total = Math.round(Number(minutes) || 0);
  if (total <= 0) return '';
  if (total < 60) return `${total} min`;
  const rest = total % 60;
  return `${Math.floor(total / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`;
}

/** O nome do projeto de uma tarefa que guarda o id, o nome ou o objeto inteiro. */
export function projectName(
  task: { project?: unknown } | null | undefined,
  projects: ReadonlyArray<{ _id?: unknown; name?: string }>,
): string {
  const project = task?.project;
  if (!project) return '';
  if (typeof project === 'object') return String((project as { name?: string }).name ?? '');
  const found = projects.find((p) => String(p._id) === String(project) || p.name === project);
  return found?.name ?? '';
}

/**
 * Recompensa base estimada da tarefa (espelha `REWARD_TUNING` em Backend/gamification/rules/reward-rules.util.ts).
 * Tarefas de manutenção (`upkeep`) não rendem XP nem moedas.
 */
export function estimateTaskReward(
  task: TaskLike | null | undefined,
): { xp: number; coins: number } | null {
  if (!task) return null;
  const record = task as TaskLike & {
    difficulty?: number | null;
    pomodorosDid?: number | null;
    isMilestone?: boolean;
    waveId?: unknown;
    taskKind?: string;
  };
  if (record.taskKind === 'upkeep') return null;
  const clamp = (v: unknown, min: number, max: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
  };
  const difficulty = clamp(record.difficulty, 0, 5);
  const priority = clamp(task.priority, 0, 4);
  const pomodoros = clamp(record.pomodorosDid, 0, 8);
  let xp = 10 + difficulty * 8 + priority * 3 + pomodoros * 5;
  if (record.isMilestone || record.waveId) xp *= 1.2;
  const roundedXp = Math.max(1, Math.round(xp));
  return { xp: roundedXp, coins: Math.round(roundedXp * 0.2) };
}
