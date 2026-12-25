// A semana ainda cabe nos dias que restam? (Fase 15B, item 24, ADR-032). Regras puras: comparam o que vence até cada dia com
// o tempo livre até lá e, se faltar espaço, propõem mudar uma tarefa de dia ou baixar a meta do plano só nesta semana.
import type { PlanRole } from '../../../mirror/rules/cycle-plan.util';
import type { AbsentDays } from '../../../shared/absence/absence.util';
import {
  MINUTES_PER_POMODORO,
  addDays,
  dueDayKey,
  diffDays,
  isOpen,
  isStarted,
  remainingPomodoros,
  type PlanTask,
} from './day-plan.util';

/** Números provisórios, à espera do uso real (ver FASE-15B-PENDENCIAS.md). */
export const WEEK_FIT_TUNING = {
  /** A falta de espaço só conta dentro destes dias, hoje incluído. */
  days: 7,
  /** Até quantos dias depois da semana uma tarefa pode ser levada. */
  extraDays: 14,
  maxProposals: 3,
  /** Menos que isto não é aperto, em minutos. */
  slack: 30,
  /** A meta baixa de meia em meia hora, e nunca para menos que isto. */
  step: 30,
  minGoal: 30,
} as const;

/** Quantos dias de capacidade as regras precisam receber. */
export const WEEK_FIT_SPAN = WEEK_FIT_TUNING.days + WEEK_FIT_TUNING.extraDays;

/** A meta desta semana de um projeto do plano. */
export interface WeekGoal {
  projectId: string;
  role: PlanRole;
  name: string;
  /** Minutos: a meta que vale agora e o que já foi feito. */
  goal: number;
  minutes: number;
  /** Último dia da semana do plano. */
  until: string;
}

export interface WeekInput {
  tasks: PlanTask[];
  today: string;
  tzOffsetMinutes: number;
  /** O tempo livre do dia inteiro, em minutos, a partir de hoje (`WEEK_FIT_SPAN` dias). */
  capacity: number[];
  away?: AbsentDays;
  /** O que ainda resta de hoje, em minutos. */
  leftToday: number;
  goals: WeekGoal[];
  /** Propostas que a pessoa já ignorou. */
  ignored: ReadonlySet<string>;
  /** Tarefas das quais outras dependem: não são levadas para depois. */
  unlocks?: Map<string, number>;
  projectDeadlineDays?: Map<string, number>;
}

interface Shortage {
  /** Até este dia não cabe: o que há para fazer e o tempo livre, em minutos. */
  until: string;
  work: number;
  free: number;
}
export type WeekProposal = Shortage &
  (
    | { key: string; kind: 'move'; taskId: string; name: string; from: string; to: string }
    | {
        key: string;
        kind: 'goal';
        projectId: string;
        role: PlanRole;
        name: string;
        from: number;
        to: number;
        /** Quanto falta da meta de agora. */
        missing: number;
      }
  );

export interface WeekFit {
  tight: boolean;
  proposals: WeekProposal[];
  /** Fora da conta: sem prazo, e as atrasadas (que têm o próprio "Replanejar"). */
  undated: number;
  overdue: number;
}

interface Job {
  task: PlanTask;
  day: number;
  need: number;
}

const isHabit = (task: PlanTask) => Boolean(task.recurringRule || task.parentRecurringId);

export function fitWeek(input: WeekInput): WeekFit {
  const T = WEEK_FIT_TUNING;
  const { today, capacity } = input;
  const jobs: Job[] = [];
  let undated = 0;
  let overdue = 0;
  for (const task of input.tasks.filter(isOpen)) {
    const key = dueDayKey(task, input);
    const day = key ? diffDays(today, key) : null;
    if (day === null) undated += 1;
    else if (day < 0) overdue += 1;
    else jobs.push({ task, day, need: remainingPomodoros(task) * MINUTES_PER_POMODORO });
  }
  const goals = input.goals.map((goal) => ({ ...goal, day: diffDays(today, goal.until) }));

  const proposals: WeekProposal[] = [];

  /** O que falta da meta além das tarefas já marcadas para a semana do plano: o mesmo tempo não conta duas vezes. */
  const uncovered = ({ projectId, goal, minutes, day }: (typeof goals)[number]) =>
    Math.max(
      0,
      goal -
        minutes -
        jobs.reduce(
          (sum, job) => sum + (job.task.projectId === projectId && job.day <= day ? job.need : 0),
          0,
        ),
    );
  const workUntil = (day: number) =>
    jobs.reduce((sum, job) => sum + (job.day <= day ? job.need : 0), 0) +
    goals.reduce((sum, goal) => sum + (goal.day <= day ? uncovered(goal) : 0), 0);
  // para hoje vale o dia inteiro, senão toda noite com uma tarefa aberta pareceria um aperto da semana
  const freeUntil = (day: number) =>
    day === 0
      ? capacity[0]
      : input.leftToday + capacity.slice(1, day + 1).reduce((sum, minutes) => sum + minutes, 0);
  const missingUntil = (day: number) => workUntil(day) - freeUntil(day);

  /** O primeiro dia até o qual não cabe. */
  const tightDay = (): number | null => {
    for (let day = 0; day < T.days; day++) if (missingUntil(day) >= T.slack) return day;
    return null;
  };

  /** Baixar a meta vem antes de mexer em prazo; primeiro a do apoio. */
  const easeGoal = (day: number, shortage: Shortage): WeekProposal | null => {
    for (const role of ['support', 'main'] as const) {
      const goal = goals.find((item) => item.role === role && item.day <= day);
      const key = goal && `goal:${goal.projectId}`;
      if (!goal || !key || input.ignored.has(key)) continue;
      const cut = Math.min(
        Math.ceil(missingUntil(day) / T.step) * T.step,
        uncovered(goal),
        goal.goal - T.minGoal,
      );
      if (cut < T.step) continue;
      const from = goal.goal;
      goal.goal -= cut;
      const { projectId, name, minutes } = goal;
      const to = goal.goal;
      return {
        ...shortage,
        key,
        kind: 'goal',
        projectId,
        role,
        name,
        from,
        to,
        missing: from - minutes,
      };
    }
    return null;
  };

  /** O primeiro dia, depois do aperto, em que a tarefa cabe; de preferência, um dia com espaço só dela. */
  const dayFor = (job: Job, after: number): number | null => {
    const limit = Math.min(
      WEEK_FIT_SPAN - 1,
      input.projectDeadlineDays?.get(job.task.projectId ?? '') ?? Infinity,
    );
    let fallback: number | null = null;
    for (let day = after + 1; day <= limit; day++) {
      if (missingUntil(day) >= T.slack) continue;
      const taken = jobs.reduce((sum, other) => sum + (other.day === day ? other.need : 0), 0);
      if (taken + job.need <= capacity[day]) return day;
      if (capacity[day] > 0) fallback ??= day;
    }
    return fallback;
  };

  const moveTask = (day: number, shortage: Shortage): WeekProposal | null => {
    const missing = missingUntil(day);
    const inPlan = new Set(goals.map(({ projectId }) => projectId));
    /** Vai primeiro a que menos faz falta: não começada, fora do plano, de menor prioridade e que sozinha resolve. */
    const rank = ({ task, need }: Job): number[] => [
      Number(isStarted(task)),
      Number(inPlan.has(task.projectId ?? '')),
      Number(task.priority) || 1,
      Number(need < missing),
      need < missing ? -need : need,
    ];
    const candidates = jobs
      .filter(
        ({ task, day: due }) =>
          due <= day &&
          !isHabit(task) &&
          !input.unlocks?.get(task.id) &&
          !input.ignored.has(`move:${task.id}`) &&
          // a mesma tarefa não anda duas vezes
          !proposals.some(({ key }) => key === `move:${task.id}`),
      )
      .map((job) => ({ job, rank: rank(job) }))
      .sort((a, b) => {
        const i = a.rank.findIndex((value, index) => value !== b.rank[index]);
        return i < 0 ? b.job.day - a.job.day : a.rank[i] - b.rank[i];
      });
    for (const { job } of candidates) {
      const from = job.day;
      const to = dayFor(job, day);
      if (to === null) continue;
      job.day = to;
      // tarefa do plano: tirada da semana, o tempo dela volta para a meta, e nada muda
      if (missingUntil(day) >= missing) {
        job.day = from;
        continue;
      }
      return {
        ...shortage,
        key: `move:${job.task.id}`,
        kind: 'move',
        taskId: job.task.id,
        name: job.task.name,
        from: addDays(today, from),
        to: addDays(today, to),
      };
    }
    return null;
  };

  const tight = tightDay() !== null;
  // cada proposta já conta com as anteriores aceitas
  while (proposals.length < T.maxProposals) {
    const day = tightDay();
    if (day === null) break;
    const shortage = { until: addDays(today, day), work: workUntil(day), free: freeUntil(day) };
    const next = easeGoal(day, shortage) ?? moveTask(day, shortage);
    if (!next) break;
    // a mesma meta não aparece em duas propostas: a segunda junta-se à primeira
    const same = proposals.find((item) => item.key === next.key);
    if (same && same.kind === 'goal' && next.kind === 'goal') same.to = next.to;
    else proposals.push(next);
  }
  return { tight, proposals, undated, overdue };
}
