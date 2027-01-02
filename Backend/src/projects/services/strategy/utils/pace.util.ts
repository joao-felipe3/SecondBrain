/**
 * "Ritmo & Prazo" para um projeto de uma pessoa só, planejado em ondas.
 *
 * - Prazo & folga: horas restantes de TODOS os pacotes da WBS ÷ ritmo (planejado e real) → término
 *   previsto e folga até o prazo. É a corrente crítica que importa para quem executa tudo em sequência.
 * - Próximos passos: tarefas abertas do horizonte em ordem de execução, liberadas × bloqueadas pelas
 *   dependências.
 * Funções puras, sem banco.
 */

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const MS_PER_WEEK = 7 * MS_PER_DAY;
/** Janela do ritmo real: últimas 4 semanas */
const PACE_WINDOW_DAYS = 28;

export interface PacePackage {
  id: string;
  hours: number;
}

export interface PaceTask {
  id: string;
  name: string;
  parentWbsNodeId?: string;
  isConcluded?: boolean;
  /** horas estimadas da tarefa */
  hours: number;
  priority?: number;
  createdAt?: Date;
  waveNumber?: number;
}

/** Horas de estudo registradas num pacote, à mão ou na Academia, fora das tarefas */
export interface PackageSession {
  packageId: string;
  hours: number;
}

/** Dos registros de progresso, só as sessões ligadas a um pacote (as outras vêm de tarefas) */
export function packageSessions(
  entries: Array<{ source?: string; wbsNodeId?: string; completedHours?: number }>,
): PackageSession[] {
  return entries
    .filter((e) => (e.source === 'manual' || e.source === 'academy') && !!e.wbsNodeId)
    .map((e) => ({ packageId: String(e.wbsNodeId), hours: Number(e.completedHours) || 0 }));
}

/** Mesma estimativa de horas da tarefa usada no Frontend (PERT → pomodoros → 1h). */
export function estimateTaskHours(task: {
  pertExpectedMinutes?: number;
  pomodorosPlanned?: number;
}): number {
  if (typeof task.pertExpectedMinutes === 'number' && task.pertExpectedMinutes > 0) {
    return task.pertExpectedMinutes / 60;
  }
  if (typeof task.pomodorosPlanned === 'number' && task.pomodorosPlanned > 0) {
    return task.pomodorosPlanned * 0.5;
  }
  return 1;
}

export interface PaceProgressEntry {
  date: Date;
  hours: number;
}

export interface PaceWave {
  waveNumber: number;
  startDate: Date;
  endDate: Date;
  status: 'planned' | 'active' | 'completed';
}

export type PaceStatus = 'on_track' | 'tight' | 'late' | 'no_plan';

export interface PaceForecast {
  totalHours: number;
  doneHours: number;
  remainingHours: number;
  weeklyPlanned: number;
  /** dessas horas, quantas as revisões dos cartões ocupam (projeto de estudo); o resto é trabalho novo */
  reviewWeekly: number;
  /** horas/semana reais nas últimas 4 semanas (null sem histórico) */
  weeklyActual: number | null;
  deadline: string | null;
  finishAtPlannedPace: string | null;
  finishAtActualPace: string | null;
  /** semanas entre o término previsto e o prazo (negativo = atraso) */
  slackWeeksPlanned: number | null;
  slackWeeksActual: number | null;
  /** horas/semana necessárias para cumprir o prazo a partir de hoje */
  requiredWeekly: number | null;
  status: PaceStatus;
  currentWave: { waveNumber: number; endDate: string; delayDays: number } | null;
}

const roundTo = (v: number, step = 0.5) => Math.round(v / step) * step;
const iso = (d: Date) => d.toISOString();

/**
 * Trabalho feito por pacote (tarefas concluídas + sessões registradas à mão, limitado às horas do
 * pacote) e o restante do projeto.
 */
export function remainingWork(
  packages: PacePackage[],
  tasks: Array<Partial<PaceTask> & Pick<PaceTask, 'hours'>>,
  sessions: PackageSession[] = [],
) {
  const doneByPkg = new Map<string, number>();
  const add = (id: string, hours: number) =>
    doneByPkg.set(id, (doneByPkg.get(id) || 0) + Math.max(0, hours));
  for (const t of tasks) {
    if (t.isConcluded && t.parentWbsNodeId) add(t.parentWbsNodeId, t.hours);
  }
  for (const s of sessions) add(s.packageId, s.hours);
  let total = 0;
  let done = 0;
  for (const p of packages) {
    const hours = Math.max(0, Number(p.hours) || 0);
    total += hours;
    done += Math.min(hours, doneByPkg.get(p.id) || 0);
  }
  return { totalHours: total, doneHours: done, remainingHours: Math.max(0, total - done) };
}

/** Ritmo real: horas registradas nas últimas 4 semanas (ou desde o 1º registro, se mais recente). */
export function actualWeeklyPace(entries: PaceProgressEntry[], now: Date): number | null {
  const valid = entries.filter((e) => e.date.getTime() <= now.getTime() && e.hours > 0);
  if (valid.length === 0) return null;
  const first = Math.min(...valid.map((e) => e.date.getTime()));
  const windowStart = Math.max(first, now.getTime() - PACE_WINDOW_DAYS * MS_PER_DAY);
  const days = Math.max(7, (now.getTime() - windowStart) / MS_PER_DAY);
  const hours = valid
    .filter((e) => e.date.getTime() >= windowStart)
    .reduce((sum, e) => sum + e.hours, 0);
  return Math.round((hours / (days / 7)) * 10) / 10;
}

export function buildPaceForecast(input: {
  now: Date;
  deadline: Date | null;
  weeklyPlanned: number;
  packages: PacePackage[];
  tasks: PaceTask[];
  progress: PaceProgressEntry[];
  waves: PaceWave[];
  sessions?: PackageSession[];
  reviewWeekly?: number;
}): PaceForecast {
  const { now, deadline, packages, tasks, progress, waves } = input;
  const weeklyPlanned = Math.max(0, Number(input.weeklyPlanned) || 0);
  const reviewWeekly = Math.max(0, input.reviewWeekly ?? 0);
  const work = remainingWork(packages, tasks, input.sessions);
  const weeklyActual = actualWeeklyPace(progress, now);

  const finishAt = (pace: number | null) =>
    pace && pace > 0 ? new Date(now.getTime() + (work.remainingHours / pace) * MS_PER_WEEK) : null;
  const finishPlanned = finishAt(weeklyPlanned - reviewWeekly);
  const finishActual = finishAt(weeklyActual);
  const validDeadline = deadline && !Number.isNaN(deadline.getTime()) ? deadline : null;
  const slack = (finish: Date | null) =>
    finish && validDeadline
      ? Math.round(((validDeadline.getTime() - finish.getTime()) / MS_PER_WEEK) * 10) / 10
      : null;
  const slackPlanned = slack(finishPlanned);
  const slackActual = slack(finishActual);

  const weeksLeft = validDeadline ? (validDeadline.getTime() - now.getTime()) / MS_PER_WEEK : null;
  const requiredWeekly =
    weeksLeft !== null && work.remainingHours > 0
      ? weeksLeft > 0
        ? roundTo(work.remainingHours / weeksLeft + reviewWeekly)
        : null
      : weeksLeft !== null
        ? 0
        : null;

  // Status: o ritmo real decide quando existe; sem histórico, o plano
  const reference = slackActual ?? slackPlanned;
  let status: PaceStatus;
  if (work.totalHours === 0 || reference === null) status = 'no_plan';
  else if (reference < 0) status = 'late';
  else if (reference < 2) status = 'tight';
  else status = 'on_track';

  // Onda atual e atraso dela (empurra todas as seguintes)
  const sorted = [...waves].sort((a, b) => a.waveNumber - b.waveNumber);
  const current =
    sorted.find((w) => w.status === 'active') ?? sorted.find((w) => w.status !== 'completed');
  const currentWave = current
    ? {
        waveNumber: current.waveNumber,
        endDate: iso(current.endDate),
        delayDays: Math.max(0, Math.floor((now.getTime() - current.endDate.getTime()) / MS_PER_DAY)),
      }
    : null;

  return {
    totalHours: roundTo(work.totalHours),
    doneHours: roundTo(work.doneHours),
    remainingHours: roundTo(work.remainingHours),
    weeklyPlanned,
    reviewWeekly,
    weeklyActual,
    deadline: validDeadline ? iso(validDeadline) : null,
    finishAtPlannedPace: finishPlanned ? iso(finishPlanned) : null,
    finishAtActualPace: finishActual ? iso(finishActual) : null,
    slackWeeksPlanned: slackPlanned,
    slackWeeksActual: slackActual,
    requiredWeekly,
    status,
    currentWave,
  };
}

// =============================================================================
// Próximos passos
// =============================================================================

export interface NextStepTask {
  id: string;
  name: string;
  hours: number;
  waveNumber?: number;
  blockedBy: Array<{ id: string; name: string }>;
}

export interface NextSteps {
  ready: NextStepTask[];
  blocked: NextStepTask[];
  /** pares de dependência que formam ciclo e foram ignorados */
  cycleEdges: number;
}

/**
 * Ordena as tarefas abertas (ordem topológica pelas dependências; empate: onda, prioridade, criação)
 * e separa as liberadas (nenhuma predecessora aberta) das bloqueadas. Ciclos são ignorados.
 */
export function buildNextSteps(
  tasks: PaceTask[],
  dependencies: Array<{ taskId: string; dependsOnTaskId: string }>,
): NextSteps {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const open = tasks.filter((t) => !t.isConcluded);
  const openIds = new Set(open.map((t) => t.id));

  const preds = new Map<string, Set<string>>();
  for (const d of dependencies) {
    if (!openIds.has(d.taskId) || !byId.has(d.dependsOnTaskId) || d.taskId === d.dependsOnTaskId)
      continue;
    const set = preds.get(d.taskId) || new Set<string>();
    set.add(d.dependsOnTaskId);
    preds.set(d.taskId, set);
  }

  const rank = (t: PaceTask) => [
    t.waveNumber ?? Number.MAX_SAFE_INTEGER,
    t.priority ?? 3,
    t.createdAt ? t.createdAt.getTime() : 0,
  ];
  const compare = (a: PaceTask, b: PaceTask) => {
    const ra = rank(a);
    const rb = rank(b);
    for (let i = 0; i < ra.length; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i];
    return 0;
  };

  // Kahn sobre as tarefas abertas (predecessoras concluídas não contam)
  const indegree = new Map<string, number>();
  const succ = new Map<string, string[]>();
  for (const t of open) {
    const openPreds = [...(preds.get(t.id) || [])].filter((p) => openIds.has(p));
    indegree.set(t.id, openPreds.length);
    for (const p of openPreds) succ.set(p, [...(succ.get(p) || []), t.id]);
  }
  const order: PaceTask[] = [];
  const queue = open.filter((t) => indegree.get(t.id) === 0).sort(compare);
  while (queue.length > 0) {
    const t = queue.shift()!;
    order.push(t);
    for (const s of succ.get(t.id) || []) {
      indegree.set(s, (indegree.get(s) || 0) - 1);
      if (indegree.get(s) === 0) {
        queue.push(byId.get(s)!);
        queue.sort(compare);
      }
    }
  }
  // Tarefas presas em ciclo entram no fim, na ordem natural
  const inCycle = open.filter((t) => !order.includes(t)).sort(compare);
  const cycleIds = new Set(inCycle.map((t) => t.id));
  order.push(...inCycle);

  const toStep = (t: PaceTask): NextStepTask => ({
    id: t.id,
    name: t.name,
    hours: t.hours,
    ...(t.waveNumber !== undefined ? { waveNumber: t.waveNumber } : {}),
    blockedBy: [...(preds.get(t.id) || [])]
      .filter((p) => openIds.has(p) && !(cycleIds.has(t.id) && cycleIds.has(p)))
      .map((p) => ({ id: p, name: byId.get(p)?.name || 'Tarefa' })),
  });

  const steps = order.map(toStep);
  return {
    ready: steps.filter((s) => s.blockedBy.length === 0),
    blocked: steps.filter((s) => s.blockedBy.length > 0),
    cycleEdges: inCycle.length,
  };
}

// =============================================================================
// Curva S: planejado × realizado (acumulado por semana)
// =============================================================================

export interface PaceCurvePoint {
  /** início da semana (ISO) */
  week: string;
  /** horas acumuladas no ritmo planejado desde o início do projeto */
  planned: number;
  /** horas acumuladas registradas como feitas */
  actual: number;
}

export interface PaceCurve {
  points: PaceCurvePoint[];
  /** horas feitas ÷ horas planejadas até hoje (null sem plano ou sem tempo decorrido) */
  adherence: number | null;
  /** ritmo real das últimas 4 semanas ÷ ritmo planejado (null sem plano ou sem histórico) */
  recentRatio: number | null;
}

/** Quantas semanas a curva mostra no máximo (as mais recentes) */
export const PACE_CURVE_MAX_WEEKS = 26;

/**
 * Mesma base de "Ritmo & Prazo": ritmo semanal planejado e horas registradas (ProjectProgress).
 * O planejado sobe `weeklyPlanned` por semana desde o início, limitado ao total do projeto.
 */
export function buildPaceCurve(input: {
  now: Date;
  start: Date | null;
  weeklyPlanned: number;
  totalHours: number;
  progress: PaceProgressEntry[];
  weeklyActual: number | null;
}): PaceCurve {
  const { now, weeklyPlanned, totalHours, progress, weeklyActual } = input;
  const entries = progress
    .filter((e) => e.hours > 0 && e.date.getTime() <= now.getTime())
    .sort((a, b) => a.date.getTime() - b.date.getTime());
  const firstEntry = entries[0]?.date ?? null;
  const startCandidates = [input.start, firstEntry].filter(
    (d): d is Date => !!d && !Number.isNaN(d.getTime()) && d.getTime() <= now.getTime(),
  );
  const recentRatio =
    weeklyPlanned > 0 && weeklyActual !== null
      ? Math.round((weeklyActual / weeklyPlanned) * 100) / 100
      : null;
  if (startCandidates.length === 0) return { points: [], adherence: null, recentRatio };

  const start = new Date(Math.min(...startCandidates.map((d) => d.getTime())));
  const weeks = Math.max(1, Math.ceil((now.getTime() - start.getTime()) / MS_PER_WEEK));
  const cap = totalHours > 0 ? totalHours : Number.POSITIVE_INFINITY;
  const round1 = (v: number) => Math.round(v * 10) / 10;

  const points: PaceCurvePoint[] = [];
  let cursor = 0;
  let actual = 0;
  for (let w = 1; w <= weeks; w++) {
    const weekEnd = Math.min(start.getTime() + w * MS_PER_WEEK, now.getTime());
    while (cursor < entries.length && entries[cursor].date.getTime() <= weekEnd) {
      actual += entries[cursor].hours;
      cursor++;
    }
    const elapsedWeeks = (weekEnd - start.getTime()) / MS_PER_WEEK;
    points.push({
      week: iso(new Date(start.getTime() + (w - 1) * MS_PER_WEEK)),
      planned: round1(Math.min(cap, weeklyPlanned * elapsedWeeks)),
      actual: round1(actual),
    });
  }

  const last = points[points.length - 1];
  const adherence = last.planned > 0 ? Math.round((last.actual / last.planned) * 100) / 100 : null;
  return { points: points.slice(-PACE_CURVE_MAX_WEEKS), adherence, recentRatio };
}
