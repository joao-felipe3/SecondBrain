// Plano do dia por regras (sem IA e sem rede): quais tarefas fazer primeiro, o que está em risco, quando replanejar e
// como encaixar blocos de pomodoros. Tudo por dia local (`taskDates.ts`) e com o "hoje" como argumento. Os pesos
// ficam num único objeto para ajustar sem caçar números pelo código.
import { absenceOn } from '~/composables/utils/absence';
import { addDays, type DayKey } from '~/composables/utils/dayKeys';
import { daysUntilDue, dueDay, isTaskDone } from '~/composables/utils/taskDates';

export const PLAN_WEIGHTS = {
  /** Atrasada: base + por dia de atraso (até o teto). */
  overdueBase: 100,
  overduePerDay: 5,
  overdueCap: 30,
  dueToday: 80,
  dueTomorrow: 50,
  dueIn3Days: 30,
  dueIn7Days: 15,
  /** Por nível de prioridade (1 a 4). */
  perPriorityLevel: 12,
  /** Já está em andamento: terminar o que começou. */
  doing: 20,
  /** Esforço restante pequeno (até 2 pomodoros): vitória rápida. */
  quickWin: 8,
} as const;

export const MINUTES_PER_POMODORO = 30;
export const MINIMAL_TODAY_MAX = 7;
export const TOP_LIMIT = 5;
export const MAX_BLOCKS = 3;

// guardada, arquivada ou pausada não entra no plano, como no servidor
const isOpen = (task: any) =>
  Boolean(task?._id ?? task?.id) && !isTaskDone(task) && !task?.shelf && !isRecurringTemplate(task);
/** O modelo da série só guarda a regra: quem aparece nas telas são as vezes dela. */
export const isRecurringTemplate = (task: any) =>
  Boolean(task?.recurringRule) && task?.isRecurringInstance === false && !task?.parentRecurringId;

/** Pomodoros que ainda faltam (no mínimo 1: uma tarefa aberta sempre pede ao menos um). */
export const remainingPomodoros = (task: any): number =>
  Math.max(1, (Number(task?.pomodorosPlanned) || 1) - (Number(task?.pomodorosDid) || 0));

export interface ScoredTask {
  task: any;
  score: number;
  reasons: string[];
}

/** Pontos e razões legíveis de uma tarefa para hoje. */
export function scoreTask(task: any, today: DayKey): ScoredTask {
  const W = PLAN_WEIGHTS;
  const reasons: string[] = [];
  let score = 0;

  const days = daysUntilDue(task, today);
  if (days !== null) {
    if (days < 0) {
      const late = -days;
      score += W.overdueBase + Math.min(W.overdueCap, late * W.overduePerDay);
      reasons.push(late === 1 ? 'Atrasada há 1 dia' : `Atrasada há ${late} dias`);
    } else if (days === 0) {
      score += W.dueToday;
      reasons.push('Vence hoje');
    } else if (days === 1) {
      score += W.dueTomorrow;
      reasons.push('Vence amanhã');
    } else if (days <= 3) {
      score += W.dueIn3Days;
      reasons.push(`Vence em ${days} dias`);
    } else if (days <= 7) {
      score += W.dueIn7Days;
      reasons.push(`Vence em ${days} dias`);
    }
  }

  const priority = Number(task?.priority);
  if (Number.isFinite(priority) && priority >= 1) {
    const level = Math.min(4, Math.round(priority));
    score += level * W.perPriorityLevel;
    if (level >= 3) reasons.push(level === 4 ? 'Prioridade urgente' : 'Prioridade alta');
  }

  if (task?.status === 'doing' || task?.status === 'review') {
    score += W.doing;
    reasons.push('Já está em andamento');
  }

  if (remainingPomodoros(task) <= 2) {
    score += W.quickWin;
    reasons.push('Rápida de fechar');
  }

  return { task, score, reasons };
}

const byScore = (a: ScoredTask, b: ScoredTask) =>
  b.score - a.score || String(a.task?.name ?? '').localeCompare(String(b.task?.name ?? ''), 'pt-BR');

/** Entra no "Top do dia" quem tem um motivo de tempo (prazo em até 7 dias ou atrasada) ou de andamento. */
const isRelevantToday = (task: any, today: DayKey): boolean => {
  const days = daysUntilDue(task, today);
  return (days !== null && days <= 7) || task?.status === 'doing' || task?.status === 'review';
};

/** Sem a previsão do servidor, pesada é a difícil. A que vence hoje ou já atrasou nunca sai. */
const isHeldBack = (task: any, today: DayKey): boolean => {
  const days = daysUntilDue(task, today);
  return task?.kind !== 'upkeep' && Number(task?.difficult) >= 3 && (days === null || days > 0);
};

/** As melhores tarefas para hoje, com a razão de cada uma. Num dia leve (Fase 14), a pesada dá lugar à manutenção. */
export function topForToday(
  tasks: any[],
  today: DayKey,
  limit: number = TOP_LIMIT,
  lightDay = false,
): ScoredTask[] {
  const open = (tasks || []).filter(isOpen);
  const relevant = open.filter((task) => isRelevantToday(task, today));
  const kept = lightDay ? relevant.filter((task) => !isHeldBack(task, today)) : relevant;
  const swaps = open
    .filter((task) => task?.kind === 'upkeep' && !isRelevantToday(task, today))
    .map((task) => {
      const { score, reasons } = scoreTask(task, today);
      return { task, score, reasons: ['Manutenção, leve para hoje', ...reasons] };
    })
    .sort(byScore)
    .slice(0, relevant.length - kept.length);
  return [...kept.map((task) => scoreTask(task, today)).sort(byScore), ...swaps].slice(0, limit);
}

/** As pesadas que um dia leve tirou das sugestões: as que o topo teria num dia comum. */
export const heldBackIds = (tasks: any[], today: DayKey): string[] =>
  topForToday(tasks, today)
    .filter(({ task }) => isHeldBack(task, today))
    .map(({ task }) => String(task._id ?? task.id));

/** "Hoje": o que vence hoje ou já atrasou, em ordem de pontos; mostra até `max` e diz quantas ficaram de fora. */
export function minimalToday(
  tasks: any[],
  today: DayKey,
  max: number = MINIMAL_TODAY_MAX,
): { shown: ScoredTask[]; hidden: ScoredTask[] } {
  const all = (tasks || [])
    .filter(isOpen)
    .filter((task) => {
      const days = daysUntilDue(task, today);
      return days !== null && days <= 0;
    })
    .map((task) => scoreTask(task, today))
    .sort(byScore);
  return { shown: all.slice(0, max), hidden: all.slice(max) };
}

export interface RiskItem {
  task: any;
  kind: 'overdue' | 'due-soon';
  reason: string;
  suggestedDay: DayKey;
}

/** Minutos de trabalho já marcados para cada dia (o que ainda falta das tarefas abertas com prazo no dia). */
export function loadByDay(tasks: any[]): Map<DayKey, number> {
  const load = new Map<DayKey, number>();
  for (const task of tasks || []) {
    if (!isOpen(task)) continue;
    const day = dueDay(task);
    if (!day) continue;
    load.set(day, (load.get(day) ?? 0) + remainingPomodoros(task) * MINUTES_PER_POMODORO);
  }
  return load;
}

/**
 * Primeiro dia, a partir de `from`, em que a tarefa cabe na capacidade (em minutos) junto do que já está marcado.
 * Procura até 14 dias; se nenhum couber, devolve `from` (o dia mais próximo).
 */
export function suggestDay(task: any, tasks: any[], from: DayKey, capacityMinutes: number): DayKey {
  const load = loadByDay((tasks || []).filter((t) => t !== task));
  const need = remainingPomodoros(task) * MINUTES_PER_POMODORO;
  for (let i = 0; i < 14; i++) {
    const day = addDays(from, i);
    if (!absenceOn(day) && (load.get(day) ?? 0) + need <= capacityMinutes) return day;
  }
  return from;
}

/**
 * Tarefas em risco: atrasadas, ou que vencem hoje ou amanhã e ainda nem começaram (continuam "a fazer"). Cada uma
 * vem com um dia sugerido para replanejar: o primeiro dia, de hoje em diante, que ainda tem capacidade.
 */
export function atRisk(tasks: any[], today: DayKey, capacityMinutes: number): RiskItem[] {
  const items: RiskItem[] = [];
  for (const task of (tasks || []).filter(isOpen)) {
    const days = daysUntilDue(task, today);
    if (days === null) continue;
    const started = task?.status === 'doing' || task?.status === 'review';
    if (days < 0) {
      items.push({
        task,
        kind: 'overdue',
        reason: days === -1 ? 'Atrasada há 1 dia' : `Atrasada há ${-days} dias`,
        suggestedDay: suggestDay(task, tasks, today, capacityMinutes),
      });
    } else if (days <= 1 && !started) {
      items.push({
        task,
        kind: 'due-soon',
        reason: days === 0 ? 'Vence hoje e ainda não começou' : 'Vence amanhã e ainda não começou',
        suggestedDay: suggestDay(task, tasks, addDays(today, days + 1), capacityMinutes),
      });
    }
  }
  return items.sort(
    (a, b) =>
      Number(b.kind === 'overdue') - Number(a.kind === 'overdue') ||
      (daysUntilDue(a.task, today) ?? 0) - (daysUntilDue(b.task, today) ?? 0),
  );
}

export interface Block {
  task: any;
  pomodoros: number;
  reasons: string[];
}

/**
 * De 1 a 3 blocos de execução para hoje: as melhores tarefas, na ordem, enchendo a capacidade do dia em pomodoros
 * (30 min cada). São sugestões: nada é agendado. Capacidade menor que um pomodoro, ou sem tarefa, não dá bloco.
 */
export function suggestBlocks(
  tasks: any[],
  today: DayKey,
  capacityMinutes: number,
  max: number = MAX_BLOCKS,
  lightDay = false,
): Block[] {
  let left = Math.floor(capacityMinutes / MINUTES_PER_POMODORO);
  const blocks: Block[] = [];
  for (const { task, reasons } of topForToday(tasks, today, TOP_LIMIT * 2, lightDay)) {
    if (left <= 0 || blocks.length >= max) break;
    const pomodoros = Math.min(remainingPomodoros(task), left);
    blocks.push({ task, pomodoros, reasons });
    left -= pomodoros;
  }
  return blocks;
}
