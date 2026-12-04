// Consistência (Onda C, itens 8, 10, 19 e 20): métricas por evidência, missões, conquistas, streak com congelamento e o
// modo vitórias pequenas. Tudo é dado + regra pura; os serviços só leem o razão e aplicam. Números provisórios (veja
// Project/PHASE6_PENDING_DECISIONS.md). O mesmo avaliador de métricas vira o desbloqueio das skill trees da Fase 10.
import { seededUnit } from './bonus-rules.util';

/** O que dá para medir no razão (por período) ou no estado. */
export type Metric =
  | 'tasks'
  | 'hardTasks'
  | 'focus'
  | 'deepWork'
  | 'checkIns'
  | 'activeDays'
  | 'hardTaskDays'
  | 'rewardsRedeemed'
  | 'streakBest'
  | 'level';

export interface Criterion {
  metric: Metric;
  target: number;
}

// ------------------------------------------------------------------------------------------------ missões

export interface MissionDef extends Criterion {
  id: string;
  title: string;
  xp: number;
  coins: number;
}

export const DAILY_MISSIONS: readonly MissionDef[] = [
  { id: 'd-tasks-3', title: 'Concluir 3 tarefas', metric: 'tasks', target: 3, xp: 15, coins: 4 },
  {
    id: 'd-hard-1',
    title: 'Concluir 1 tarefa difícil',
    metric: 'hardTasks',
    target: 1,
    xp: 20,
    coins: 5,
  },
  { id: 'd-focus-2', title: 'Fazer 2 focos completos', metric: 'focus', target: 2, xp: 15, coins: 4 },
  {
    id: 'd-deep-1',
    title: 'Fazer 1 trabalho profundo',
    metric: 'deepWork',
    target: 1,
    xp: 20,
    coins: 5,
  },
  {
    id: 'd-check-in',
    title: 'Marcar o check-in do dia',
    metric: 'checkIns',
    target: 1,
    xp: 5,
    coins: 1,
  },
];

export const WEEKLY_MISSIONS: readonly MissionDef[] = [
  {
    id: 'w-active-5',
    title: 'Agir em 5 dias da semana',
    metric: 'activeDays',
    target: 5,
    xp: 60,
    coins: 15,
  },
  {
    id: 'w-hard-3',
    title: 'Concluir 3 tarefas difíceis',
    metric: 'hardTasks',
    target: 3,
    xp: 50,
    coins: 12,
  },
  {
    id: 'w-focus-10',
    title: 'Fazer 10 focos completos',
    metric: 'focus',
    target: 10,
    xp: 60,
    coins: 15,
  },
  {
    id: 'w-deep-3',
    title: 'Fazer 3 trabalhos profundos',
    metric: 'deepWork',
    target: 3,
    xp: 60,
    coins: 15,
  },
  { id: 'w-tasks-12', title: 'Concluir 12 tarefas', metric: 'tasks', target: 12, xp: 50, coins: 12 },
];

/** Missões muito fáceis do modo vitórias pequenas (item 20): o reforço é maior. */
export const SMALL_WINS_MISSIONS: readonly MissionDef[] = [
  {
    id: 's-task-1',
    title: 'Concluir 1 tarefa, qualquer uma',
    metric: 'tasks',
    target: 1,
    xp: 20,
    coins: 5,
  },
  { id: 's-focus-1', title: 'Fazer 1 foco completo', metric: 'focus', target: 1, xp: 20, coins: 5 },
  {
    id: 's-check-in',
    title: 'Marcar o check-in do dia',
    metric: 'checkIns',
    target: 1,
    xp: 10,
    coins: 2,
  },
];

export const MISSIONS_PER_DAY = 3;
export const MISSIONS_PER_WEEK = 3;

/** Escolhe `count` missões do catálogo, sempre as mesmas para a mesma semente (dia ou semana). */
export function pickMissions(catalog: readonly MissionDef[], count: number, seed: string): MissionDef[] {
  return [...catalog]
    .map((mission) => ({ mission, order: seededUnit(`${seed}:${mission.id}`) }))
    .sort((a, b) => a.order - b.order)
    .slice(0, Math.max(0, count))
    .map((x) => x.mission);
}

// ------------------------------------------------------------------------------------------------ conquistas

export interface AchievementDef extends Criterion {
  id: string;
  name: string;
  description: string;
  xp: number;
}

/** Catálogo como dado (item 8): cada conquista é um critério sobre a evidência do histórico. */
export const ACHIEVEMENTS: readonly AchievementDef[] = [
  {
    id: 'first-task',
    name: 'Primeiro contrato',
    description: 'Concluir a primeira tarefa.',
    metric: 'tasks',
    target: 1,
    xp: 10,
  },
  {
    id: 'tasks-50',
    name: 'Veterano do mural',
    description: 'Concluir 50 tarefas.',
    metric: 'tasks',
    target: 50,
    xp: 50,
  },
  {
    id: 'focus-10',
    name: 'Mente afiada',
    description: 'Completar 10 focos.',
    metric: 'focus',
    target: 10,
    xp: 25,
  },
  {
    id: 'focus-100',
    name: 'Mestre do foco',
    description: 'Completar 100 focos.',
    metric: 'focus',
    target: 100,
    xp: 100,
  },
  {
    id: 'hard-5',
    name: 'Quebra-dragões',
    description: 'Concluir 5 tarefas difíceis.',
    metric: 'hardTasks',
    target: 5,
    xp: 30,
  },
  {
    id: 'hard-days-5',
    name: 'Constância de ferro',
    description: 'Concluir uma tarefa difícil em 5 dias diferentes.',
    metric: 'hardTaskDays',
    target: 5,
    xp: 40,
  },
  {
    id: 'deep-5',
    name: 'Mergulho profundo',
    description: 'Fazer 5 trabalhos profundos.',
    metric: 'deepWork',
    target: 5,
    xp: 40,
  },
  {
    id: 'streak-7',
    name: 'Semana inteira',
    description: 'Chegar a 7 dias seguidos de ação.',
    metric: 'streakBest',
    target: 7,
    xp: 40,
  },
  {
    id: 'streak-30',
    name: 'Mês de ferro',
    description: 'Chegar a 30 dias seguidos de ação.',
    metric: 'streakBest',
    target: 30,
    xp: 120,
  },
  {
    id: 'check-in-7',
    name: 'Diário de bordo',
    description: 'Marcar 7 check-ins.',
    metric: 'checkIns',
    target: 7,
    xp: 15,
  },
  {
    id: 'reward-1',
    name: 'Merecido',
    description: 'Resgatar a primeira recompensa.',
    metric: 'rewardsRedeemed',
    target: 1,
    xp: 10,
  },
  {
    id: 'level-5',
    name: 'Aventureiro de renome',
    description: 'Chegar ao nível 5.',
    metric: 'level',
    target: 5,
    xp: 0,
  },
];

/** Progresso de um critério (0 a 1) e se foi cumprido. */
export function criterionProgress(criterion: Criterion, value: number) {
  const target = Math.max(1, criterion.target);
  const current = Math.max(0, Math.floor(Number(value) || 0));
  return { current: Math.min(current, target), target, done: current >= target };
}

// ------------------------------------------------------------------------------------------------ streak

export interface StreakState {
  current: number;
  best: number;
}

/** O que aconteceu num dia fechado, para o streak. */
export type DayOutcome = 'action' | 'protected' | 'frozen' | 'missed';

/**
 * Avança o streak um dia: ação soma; dia protegido (pausa, hábito pulado) ou congelado mantém; dia perdido zera.
 */
export function advanceStreak(state: StreakState, outcome: DayOutcome): StreakState {
  if (outcome === 'action') {
    const current = state.current + 1;
    return { current, best: Math.max(state.best, current) };
  }
  if (outcome === 'missed') return { current: 0, best: state.best };
  return { ...state };
}

/** Streak mostrado hoje: o acertado até ontem, mais hoje se já houve ação (hoje ainda não pode quebrar). */
export function displayedStreak(settled: StreakState, actionToday: boolean): StreakState {
  if (!actionToday) return settled;
  const current = settled.current + 1;
  return { current, best: Math.max(settled.best, current) };
}

// ------------------------------------------------------------------------------------------------ vitórias pequenas

export const SMALL_WINS_TUNING = {
  /** Dias seguidos de baixa conclusão para oferecer o modo. */
  lowDays: 3,
  /** Um dia é "de baixa conclusão" com no máximo este número de tarefas concluídas. */
  lowDayMaxTasks: 0,
  /** Durações que o usuário pode escolher (horas). */
  durations: [24, 48, 72] as const,
  /** Depois de recusar, não oferece de novo por estes dias. */
  quietDaysAfterDecline: 3,
  /** Reforço das tarefas fáceis (dificuldade até 2) durante o modo: XP e moedas × este fator. */
  easyTaskFactor: 2,
} as const;

/** Os últimos `lowDays` dias fechados foram todos de baixa conclusão? */
export function shouldOfferSmallWins(tasksPerClosedDay: readonly number[]): boolean {
  const { lowDays, lowDayMaxTasks } = SMALL_WINS_TUNING;
  if (tasksPerClosedDay.length < lowDays) return false;
  return tasksPerClosedDay.slice(-lowDays).every((n) => n <= lowDayMaxTasks);
}

export const isSmallWinsDuration = (
  hours: unknown,
): hours is (typeof SMALL_WINS_TUNING.durations)[number] =>
  (SMALL_WINS_TUNING.durations as readonly number[]).includes(Number(hours));
