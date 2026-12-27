// Alocação do dia por regras (Fase 9, Q12/Q13): atribui cada missão a uma JANELA livre da rotina, não a um horário
// exato. Sem IA e sem rede. As janelas vêm do orçamento do servidor; aqui só se decide quem entra onde.
import { MINUTES_PER_POMODORO, remainingPomodoros } from '~/composables/utils/dayPlan';
import type { MaybeTask, TaskLike } from '~/models/Task';

/** Mesma forma da janela do servidor (`FreeWindow`). Minutos desde a meia-noite. */
export interface DayWindow {
  start: number;
  end: number;
  minutes: number;
  /** `maker`: cabe um bloco de foco (30 min ou mais); `manager`: só missões curtas. */
  fit: 'maker' | 'manager';
}

export interface DayChip {
  id: string;
  name: string;
  /** Tempo que a missão pede: pomodoros que faltam × 30 min. */
  minutes: number;
  priority?: number;
  /** Presa a uma âncora que ainda não aconteceu: o nome dela e a hora antes da qual a missão não entra. */
  lockedBy?: string;
  notBefore?: number;
  /** Presa a uma âncora (bloqueada ou não): o nome e a hora dela. É o preparo que o "agora" põe na frente. */
  stackedTo?: string;
  stackedAt?: number;
}

/** Missão que cabe numa janela "manager" (curta): até um pomodoro. */
export const MANAGER_MAX_MINUTES = MINUTES_PER_POMODORO;

/** Um pomodoro (25 min de foco) cabe daqui para cima; a janela menor é um respiro, e não recebe missão. */
export const MISSION_WINDOW_MINUTES = 25;

/** Quantos minutos de missão a janela aceita: a de 25 a 29 min recebe uma de um pomodoro (30 com a pausa). */
export const roomOf = (minutes: number): number =>
  minutes >= MISSION_WINDOW_MINUTES ? Math.max(minutes, MINUTES_PER_POMODORO) : minutes;

export const chipOf = (task: MaybeTask): DayChip => ({
  id: String(task?._id ?? task?.id),
  name: String(task?.name ?? ''),
  minutes: remainingPomodoros(task) * MINUTES_PER_POMODORO,
  ...(task?.priority ? { priority: Number(task.priority) } : {}),
});

/** Junta listas de tarefas sem repetir, na ordem em que aparecem (a primeira lista manda). */
export function chipsFrom(...lists: TaskLike[][]): DayChip[] {
  const seen = new Set<string>();
  const chips: DayChip[] = [];
  for (const task of lists.flat()) {
    const chip = chipOf(task);
    if (!chip.id || chip.id === 'undefined' || seen.has(chip.id)) continue;
    seen.add(chip.id);
    chips.push(chip);
  }
  return chips;
}

export type Assignments = Record<string, number>;

/** Minutos já ocupados por missões numa janela. */
export function usedMinutes(index: number, assignments: Assignments, chips: DayChip[]): number {
  return chips.reduce((sum, chip) => (assignments[chip.id] === index ? sum + chip.minutes : sum), 0);
}

/** A missão cabe nesta janela, somando o que já está nela? Missão longa nunca entra em janela "manager". */
export function fitsWindow(
  windows: DayWindow[],
  index: number,
  chip: DayChip,
  assignments: Assignments,
  chips: DayChip[],
): boolean {
  const window = windows[index];
  if (!window) return false;
  // presa a uma âncora que ainda não aconteceu: não entra antes dela
  if (chip.notBefore !== undefined && window.start < chip.notBefore) return false;
  if (window.fit === 'manager' && chip.minutes > MANAGER_MAX_MINUTES) return false;
  const others = chips.filter((c) => c.id !== chip.id);
  return usedMinutes(index, assignments, others) + chip.minutes <= roomOf(window.minutes);
}

export interface AllocationResult {
  assignments: Assignments;
  /** Missões que não couberam em nenhuma janela (ficam na bandeja). */
  unplaced: string[];
}

/**
 * Distribui as missões na ordem recebida (a do plano: mais urgente primeiro). Cada uma vai para a primeira janela em que
 * cabe; o total nunca passa da capacidade do dia (livre menos a folga de 20%). O que sobra fica na bandeja.
 * Missões já posicionadas à mão (`keep`) ficam onde estão.
 */
export function allocateDay(
  windows: DayWindow[],
  chips: DayChip[],
  capacityMinutes: number,
  keep: Assignments = {},
): AllocationResult {
  const assignments: Assignments = {};
  // na ordem em que o usuário deixou, que é a ordem dentro de cada janela
  const known = new Set(chips.map((chip) => chip.id));
  for (const [id, at] of Object.entries(keep)) {
    if (known.has(id) && windows[at]) assignments[id] = at;
  }
  let planned = chips.reduce(
    (sum, chip) => (assignments[chip.id] !== undefined ? sum + chip.minutes : sum),
    0,
  );
  const unplaced: string[] = [];
  for (const chip of chips) {
    if (assignments[chip.id] !== undefined) continue;
    const index =
      planned + chip.minutes <= capacityMinutes
        ? windows.findIndex((_, i) => fitsWindow(windows, i, chip, assignments, chips))
        : -1;
    if (index < 0) {
      unplaced.push(chip.id);
      continue;
    }
    assignments[chip.id] = index;
    planned += chip.minutes;
  }
  return { assignments, unplaced };
}

/** Minutos planejados no dia (soma das missões que estão numa janela). */
export function plannedMinutes(assignments: Assignments, chips: DayChip[]): number {
  return chips.reduce((sum, chip) => (assignments[chip.id] !== undefined ? sum + chip.minutes : sum), 0);
}

/** "08:30" para minutos desde a meia-noite (passar de 1440 volta ao começo do dia). */
export function clock(minute: number): string {
  const m = ((Math.round(minute) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export type OvercommitState = 'comfortable' | 'tight' | 'over';

/** Folgado até 80% do tempo livre, apertado até 100%, estourou acima disso (nunca bloqueia; é só aviso). */
export function overcommitOf(
  planned: number,
  free: number,
): { state: OvercommitState; ratio: number; overflowMinutes: number } {
  const ratio = free > 0 ? planned / free : planned > 0 ? Infinity : 0;
  const state: OvercommitState = ratio > 1 ? 'over' : ratio > 0.8 ? 'tight' : 'comfortable';
  return { state, ratio, overflowMinutes: Math.max(0, planned - free) };
}
