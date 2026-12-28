// Plano do dia por regras (sem IA): o que fazer primeiro, o que está em risco, onde replanejar e como encaixar blocos de
// pomodoros. Funções puras: o "hoje" e o fuso vêm do cliente (`date`, `tzOffsetMinutes`), nunca do relógio do servidor.
// Os pesos ficam num único objeto para ajustar sem caçar números pelo código.

import {
  cycleDayOn,
  type CycleDayPeriod,
  type CyclePeriodSchedule,
  type PlanRole,
} from '../../../mirror/rules/cycle-plan.util';
import {
  matchesFlowTarget,
  type FlowDifficultyBand,
  type FlowZone,
} from '../../../mirror/rules/flow-leveling.util';
import { inLightWeek, type LightWeekPeriod } from '../../../mirror/rules/light-week.util';
import type { AbsentDays, DaySpan } from '../../../shared/absence/absence.util';

export const DAY_PLAN_WEIGHTS = {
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
  /** Está na onda atual do projeto / sobrou de uma onda já concluída / é de uma onda ainda distante. */
  currentWave: 25,
  leftoverWave: 10,
  futureWave: -20,
  /** Bloqueada por tarefa aberta da qual depende (não dá para começar). */
  blocked: -60,
  /** Libera outras tarefas: por tarefa liberada, até o teto. */
  unlocksEach: 8,
  unlocksCap: 24,
  /** O projeto vence em até `projectDeadlineWindowDays`. */
  projectDeadlineSoon: 10,
  /** Do plano de algumas semanas (Fase 15B): pesa menos que qualquer prazo. */
  cycleMain: 9,
  cycleSupport: 5,
  /** Nivelamento de Flow (Fase 16, item 18): empurrão suave e desligável para o nível de desafio ideal. */
  flowMatch: 6,
} as const;

export const MINUTES_PER_POMODORO = 30;
export const MINIMAL_TODAY_MAX = 7;
export const TOP_LIMIT = 5;
export const MAX_BLOCKS = 3;
export const PROJECT_DEADLINE_WINDOW_DAYS = 14;
const SEARCH_DAYS = 14;
const DAY_MS = 24 * 60 * 60 * 1000;

export type WaveRole = 'current' | 'next' | 'future' | 'past';

export interface PlanTask {
  id: string;
  name: string;
  status?: string;
  priority?: number;
  difficult?: number;
  pomodorosPlanned?: number;
  pomodorosDid?: number;
  deadline?: Date | string | null;
  isConcluded?: boolean;
  projectId?: string;
  waveId?: string;
  recurringRule?: unknown;
  isRecurringInstance?: boolean;
  parentRecurringId?: string;
  kind?: 'quest' | 'upkeep';
}

/**
 * Dia que pede leveza: Survival, Sanidade crítica (Fase 14, item 12), dívida de manutenção (Fase 9, item 27) ou
 * dia de recuperação deliberada do plano de ciclo (Fase 15B, item 22). Os ids vêm da estimativa de esforço.
 */
export interface LightDayContext {
  reason: 'survival' | 'sanity' | 'debt' | 'recovery';
  heavy: ReadonlySet<string>;
  light: ReadonlySet<string>;
}

export interface PlanContext {
  /** Dia local do cliente (AAAA-MM-DD). */
  today: string;
  /** `Date#getTimezoneOffset()` do cliente (Brasil: 180). */
  tzOffsetMinutes: number;
  capacityMinutes: number;
  /** Capacidade só de hoje, já com o modo do dia (Fase 14). Sem ela, vale `capacityMinutes`. */
  todayCapacityMinutes?: number;
  /** Semana leve aceita (Fase 15B): encolhe também os outros dias dela. */
  lightWeek?: LightWeekPeriod | null;
  /** Periodização do plano de ciclo (Fase 15B, item 22): semanas pesadas/médias/leves e dias de recuperação. */
  cycleSchedule?: CyclePeriodSchedule | null;
  /** Projetos do plano de algumas semanas que ainda não cumpriram a meta da semana. */
  cycleFocus?: Map<string, PlanRole>;
  /** Alvo de desafio sugerido pelo nivelamento de Flow (Fase 16, itens 18 e 21). */
  flowTarget?: {
    zone: FlowZone;
    recommendedDifficulty: FlowDifficultyBand;
    dailyGoalFactor: number;
    summary: string;
    detail: string;
  } | null;
  /** Nomes das tarefas abertas das quais a tarefa depende. */
  blockedBy?: Map<string, string[]>;
  /** Quantas tarefas abertas dependem desta. */
  unlocks?: Map<string, number>;
  /** Papel de cada onda no andamento do projeto dela. */
  waveRole?: Map<string, WaveRole>;
  /** Dias até o prazo de cada projeto (negativo: já passou). */
  projectDeadlineDays?: Map<string, number>;
  /** Quanto cada fator pesa, em % (100 = o padrão; 0 ignora o fator; 200 dobra). */
  weightPercent?: Partial<Record<'deadline' | 'priority' | 'wave' | 'dependencies', number>>;
  /** Tamanho da lista "Hoje" (o resto vai para "mais N"). */
  todayMax?: number;
  /** Skill "Radar de Ameaça" (Fase 10, Fatia 5): destaca tarefas com Threat_Level alto (<= 1 dia). */
  threatRadar?: boolean;
  /** Dias em que a pessoa está fora: nada vence neles e nada cabe neles (Fase 17B, item 22). */
  away?: AbsentDays;
  lightDay?: LightDayContext | null;
}

/** Multiplicador (0 a 2) de um grupo de pesos; sem configuração vale 1. */
const factor = (ctx: PlanContext, key: keyof NonNullable<PlanContext['weightPercent']>): number =>
  Math.max(0, Number(ctx.weightPercent?.[key] ?? 100)) / 100;

export interface ScoredTask {
  task: PlanTask;
  score: number;
  reasons: string[];
}

export interface RiskItem {
  task: PlanTask;
  kind: 'overdue' | 'due-soon';
  reason: string;
  suggestedDay: string;
}

export interface Block {
  task: PlanTask;
  pomodoros: number;
  reasons: string[];
}

/** De onde veio a capacidade do dia: da rotina (livre menos folga), do pedido ou do padrão. */
export type CapacitySource = 'routine' | 'query' | 'default';

export interface DayPlan {
  date: string;
  capacityMinutes: number;
  /** Antes do modo do dia (Fase 14); igual a `capacityMinutes` num dia normal. */
  baseCapacityMinutes: number;
  /** Só o serviço preenche (a função pura recebe a capacidade pronta). */
  capacitySource?: CapacitySource;
  top: ScoredTask[];
  blocks: Block[];
  risks: RiskItem[];
  today: { shown: ScoredTask[]; hidden: ScoredTask[] };
  /** Por que o plano está leve e quais missões pesadas saíram das sugestões; `null` num dia comum. */
  lightDay: { reason: LightDayContext['reason']; heldBack: number; heldIds: string[] } | null;
  /** A última semana leve aceita, mesmo que não cubra `date`. */
  lightWeek: LightWeekPeriod | null;
  /** O ritmo do plano de ciclo em `date` (intensidade da semana, dia de recuperação e duração de Bloco Maker). */
  cycleDay: CycleDayPeriod | null;
  /** Auditoria do nivelamento de Flow, quando ativo e fora da zona neutra (Fase 16, itens 18 e 21). */
  flowHint: { zone: FlowZone; summary: string; detail: string; dailyGoalFactor: number } | null;
  /** A ausência que cobre `date`: o plano sai vazio. */
  away: DaySpan | null;
}

// ------------------------------------------------------------------------------------------------ dias

const pad = (n: number) => String(n).padStart(2, '0');
const keyOfUtc = (date: Date) =>
  `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
const noonUtc = (key: string) => Date.parse(`${key}T12:00:00.000Z`);

export function addDays(key: string, days: number): string {
  return keyOfUtc(new Date(noonUtc(key) + days * DAY_MS));
}

export function diffDays(from: string, to: string): number {
  return Math.round((noonUtc(to) - noonUtc(from)) / DAY_MS);
}

/**
 * Dia de calendário de um prazo. Prazo à meia-noite UTC é um dia de calendário (formato antigo, da IA e das ondas);
 * os demais são instantes e valem o dia local de quem usa (`tzOffsetMinutes`).
 */
export function deadlineDayKey(value: unknown, tzOffsetMinutes: number): string | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value as string | number | Date);
  if (Number.isNaN(date.getTime())) return null;
  if (date.getUTCHours() === 0 && date.getUTCMinutes() === 0 && date.getUTCSeconds() === 0) {
    return keyOfUtc(date);
  }
  return keyOfUtc(new Date(date.getTime() - tzOffsetMinutes * 60_000));
}

/** O dia em que a tarefa vence de fato: o prazo, ou a volta da ausência em que ele caiu. */
export function dueDayKey(
  task: PlanTask,
  { tzOffsetMinutes, away }: Pick<PlanContext, 'tzOffsetMinutes' | 'away'>,
): string | null {
  const day = deadlineDayKey(task.deadline, tzOffsetMinutes);
  return day && away ? away.dueOn(day) : day;
}

const daysUntilDue = (task: PlanTask, ctx: PlanContext): number | null => {
  const day = dueDayKey(task, ctx);
  return day ? diffDays(ctx.today, day) : null;
};

// ------------------------------------------------------------------------------------------------ regras

const isDone = (task: PlanTask) => Boolean(task.isConcluded) || task.status === 'done';
const isRecurringTemplate = (task: PlanTask) =>
  Boolean(task.recurringRule) && task.isRecurringInstance === false && !task.parentRecurringId;
export const isOpen = (task: PlanTask) =>
  Boolean(task.id) && !isDone(task) && !isRecurringTemplate(task);
export const isStarted = (task: PlanTask) => task.status === 'doing' || task.status === 'review';

/** Pomodoros que ainda faltam (no mínimo 1: uma tarefa aberta sempre pede ao menos um). */
export const remainingPomodoros = (task: PlanTask): number =>
  Math.max(1, (Number(task.pomodorosPlanned) || 1) - (Number(task.pomodorosDid) || 0));

/** Com o peso das dependências em 0, ninguém é tratado como bloqueado (o fator inteiro é ignorado). */
export const isBlocked = (task: PlanTask, ctx: PlanContext) =>
  factor(ctx, 'dependencies') > 0 && (ctx.blockedBy?.get(task.id)?.length ?? 0) > 0;

function cycleBonus(task: PlanTask, ctx: PlanContext): { points: number; reason: string } | null {
  const role = task.projectId ? ctx.cycleFocus?.get(task.projectId) : undefined;
  if (!role) return null;
  return {
    points: role === 'main' ? DAY_PLAN_WEIGHTS.cycleMain : DAY_PLAN_WEIGHTS.cycleSupport,
    reason: 'Do seu plano',
  };
}

function flowBonus(task: PlanTask, ctx: PlanContext): { points: number; reason: string } | null {
  const match = matchesFlowTarget(task.difficult, ctx.flowTarget);
  if (!match) return null;
  return {
    points: DAY_PLAN_WEIGHTS.flowMatch,
    reason: match === 'stretch' ? 'Desafio na medida' : 'Mais leve para o ritmo atual',
  };
}

/** Pontos e razões legíveis de uma tarefa para hoje. */
export function scoreTask(task: PlanTask, ctx: PlanContext): ScoredTask {
  const W = DAY_PLAN_WEIGHTS;
  const reasons: string[] = [];
  let score = 0;
  const kDeadline = factor(ctx, 'deadline');
  const kPriority = factor(ctx, 'priority');
  const kWave = factor(ctx, 'wave');
  const kDeps = factor(ctx, 'dependencies');
  const add = (points: number, k: number) => {
    score += Math.round(points * k);
  };

  const days = daysUntilDue(task, ctx);
  if (days !== null) {
    if (days < 0) {
      const late = -days;
      add(W.overdueBase + Math.min(W.overdueCap, late * W.overduePerDay), kDeadline);
      reasons.push(late === 1 ? 'Atrasada há 1 dia' : `Atrasada há ${late} dias`);
    } else if (days === 0) {
      add(W.dueToday, kDeadline);
      reasons.push('Vence hoje');
    } else if (days === 1) {
      add(W.dueTomorrow, kDeadline);
      reasons.push('Vence amanhã');
    } else if (days <= 3) {
      add(W.dueIn3Days, kDeadline);
      reasons.push(`Vence em ${days} dias`);
    } else if (days <= 7) {
      add(W.dueIn7Days, kDeadline);
      reasons.push(`Vence em ${days} dias`);
    }
    if (ctx.threatRadar && days <= 1) {
      add(25, kDeadline);
      reasons.push('Radar de Ameaça (Skill)');
    }
  }

  const priority = Number(task.priority);
  if (Number.isFinite(priority) && priority >= 1) {
    const level = Math.min(4, Math.round(priority));
    add(level * W.perPriorityLevel, kPriority);
    if (level >= 3) reasons.push(level === 4 ? 'Prioridade urgente' : 'Prioridade alta');
  }

  if (isStarted(task)) {
    score += W.doing;
    reasons.push('Já está em andamento');
  }

  if (remainingPomodoros(task) <= 2) {
    score += W.quickWin;
    reasons.push('Rápida de fechar');
  }

  const role = task.waveId ? ctx.waveRole?.get(task.waveId) : undefined;
  if (role === 'current') {
    add(W.currentWave, kWave);
    reasons.push('Da onda atual');
  } else if (role === 'past') {
    add(W.leftoverWave, kWave);
    reasons.push('Sobrou de uma onda concluída');
  } else if (role === 'future') {
    add(W.futureWave, kWave);
    reasons.push('De uma onda futura');
  }

  const projectDays = task.projectId ? ctx.projectDeadlineDays?.get(task.projectId) : undefined;
  if (projectDays !== undefined && projectDays >= 0 && projectDays <= PROJECT_DEADLINE_WINDOW_DAYS) {
    score += W.projectDeadlineSoon;
    reasons.push(projectDays === 0 ? 'O projeto vence hoje' : `O projeto vence em ${projectDays} dias`);
  }

  const cycle = cycleBonus(task, ctx);
  if (cycle) {
    score += cycle.points;
    reasons.push(cycle.reason);
  }

  const flow = flowBonus(task, ctx);
  if (flow) {
    score += flow.points;
    reasons.push(flow.reason);
  }

  const unlocked = ctx.unlocks?.get(task.id) ?? 0;
  if (unlocked > 0) {
    add(Math.min(W.unlocksCap, unlocked * W.unlocksEach), kDeps);
    reasons.push(unlocked === 1 ? 'Libera 1 tarefa' : `Libera ${unlocked} tarefas`);
  }

  const blockers = ctx.blockedBy?.get(task.id) ?? [];
  if (blockers.length) {
    add(W.blocked, kDeps);
    reasons.push(
      `Bloqueada por “${blockers[0]}”${blockers.length > 1 ? ` e mais ${blockers.length - 1}` : ''}`,
    );
  }

  if (ctx.lightDay?.heavy.has(task.id)) reasons.push('Pesada');

  return { task, score, reasons };
}

const byScore = (a: ScoredTask, b: ScoredTask) =>
  b.score - a.score || a.task.name.localeCompare(b.task.name, 'pt-BR');

/** Entra no "Top do dia" quem tem um motivo de tempo (prazo em até 7 dias ou atrasada) ou de andamento. */
const isRelevantToday = (task: PlanTask, ctx: PlanContext): boolean => {
  const days = daysUntilDue(task, ctx);
  return (days !== null && days <= 7) || isStarted(task);
};

/** As melhores tarefas para hoje, com a razão de cada uma. Tarefa bloqueada não entra: não dá para começar. */
export function topForToday(
  tasks: PlanTask[],
  ctx: PlanContext,
  limit: number = TOP_LIMIT,
): ScoredTask[] {
  const open = tasks.filter(isOpen).filter((task) => !isBlocked(task, ctx));
  const relevant = open.filter((task) => isRelevantToday(task, ctx));
  const kept = relevant.filter((task) => !isHeldBack(task, ctx));
  const ranked = kept.map((task) => scoreTask(task, ctx)).sort(byScore);
  const top = [...ranked, ...lightSwaps(open, relevant.length - kept.length, ctx)].slice(0, limit);
  return [...top, ...cyclePicks(open, top, ctx)];
}

/**
 * Projeto do plano sem nenhuma tarefa na lista: a melhor dele entra no fim, mesmo sem prazo. Ela vem além do limite, para
 * nenhuma outra sair por causa do plano.
 */
function cyclePicks(open: PlanTask[], top: ScoredTask[], ctx: PlanContext): ScoredTask[] {
  const listed = new Set(top.map(({ task }) => task.projectId));
  return [...(ctx.cycleFocus?.keys() ?? [])]
    .filter((projectId) => !listed.has(projectId))
    .flatMap((projectId) =>
      open
        .filter((task) => task.projectId === projectId && !isHeldBack(task, ctx))
        .map((task) => scoreTask(task, ctx))
        .sort(byScore)
        .slice(0, 1),
    );
}

/** Missão pesada num dia leve sai das sugestões, a não ser que vença hoje ou já esteja atrasada. */
function isHeldBack(task: PlanTask, ctx: PlanContext): boolean {
  if (!ctx.lightDay?.heavy.has(task.id)) return false;
  const days = daysUntilDue(task, ctx);
  return days === null || days > 0;
}

/** O que entra no lugar das pesadas: manutenção primeiro, depois missões leves que ainda não estavam no dia. */
function lightSwaps(open: PlanTask[], count: number, ctx: PlanContext): ScoredTask[] {
  if (!count) return [];
  const isUpkeep = (item: ScoredTask) => Number(item.task.kind === 'upkeep');
  return open
    .filter((task) => ctx.lightDay?.light.has(task.id) && !isRelevantToday(task, ctx))
    .map((task) => {
      const { score, reasons } = scoreTask(task, ctx);
      const why = task.kind === 'upkeep' ? 'Manutenção, leve para hoje' : 'Leve para hoje';
      return { task, score, reasons: [why, ...reasons] };
    })
    .sort((a, b) => isUpkeep(b) - isUpkeep(a) || byScore(a, b))
    .slice(0, count);
}

/** As pesadas que o dia sugeriria se fosse comum. A que não caberia no topo de qualquer jeito não conta. */
function lightDayView(tasks: PlanTask[], ctx: PlanContext): DayPlan['lightDay'] {
  if (!ctx.lightDay) return null;
  const heldIds = topForToday(tasks, { ...ctx, lightDay: null })
    .filter(({ task }) => isHeldBack(task, ctx))
    .map(({ task }) => task.id);
  return { reason: ctx.lightDay.reason, heldBack: heldIds.length, heldIds };
}

/** "Hoje": o que vence hoje ou já atrasou, em ordem de pontos; mostra até `max` e diz quantas ficaram de fora. */
export function minimalToday(
  tasks: PlanTask[],
  ctx: PlanContext,
  max: number = MINIMAL_TODAY_MAX,
): { shown: ScoredTask[]; hidden: ScoredTask[] } {
  const all = tasks
    .filter(isOpen)
    .filter((task) => {
      const days = daysUntilDue(task, ctx);
      return days !== null && days <= 0;
    })
    .map((task) => scoreTask(task, ctx))
    .sort(byScore);
  return { shown: all.slice(0, max), hidden: all.slice(max) };
}

const capacityToday = (ctx: PlanContext) => ctx.todayCapacityMinutes ?? ctx.capacityMinutes;

/** O modo do dia vale só para hoje; a semana leve e a periodização do ciclo valem nos dias que cobrem. */
function capacityOn(day: string, ctx: PlanContext): number {
  if (ctx.away?.has(day)) return 0;
  if (day === ctx.today) return capacityToday(ctx);
  const week = ctx.lightWeek;
  const lightFactor = week && inLightWeek(week, day) ? week.factor : 1;
  const cycleFactor = cycleDayOn(ctx.cycleSchedule, day)?.capacityFactor ?? 1;
  return ctx.capacityMinutes * Math.min(lightFactor, cycleFactor);
}

/** Minutos de trabalho já marcados para cada dia (o que ainda falta das tarefas abertas com prazo no dia). */
export function loadByDay(tasks: PlanTask[], ctx: PlanContext): Map<string, number> {
  const load = new Map<string, number>();
  for (const task of tasks) {
    if (!isOpen(task)) continue;
    const day = dueDayKey(task, ctx);
    if (!day) continue;
    load.set(day, (load.get(day) ?? 0) + remainingPomodoros(task) * MINUTES_PER_POMODORO);
  }
  return load;
}

/**
 * Primeiro dia, a partir de `from`, em que a tarefa cabe na capacidade junto do que já está marcado. Procura até 14
 * dias; se nenhum couber, devolve `from` (o dia mais próximo).
 */
export function suggestDay(task: PlanTask, tasks: PlanTask[], from: string, ctx: PlanContext): string {
  const load = loadByDay(
    tasks.filter((t) => t.id !== task.id),
    ctx,
  );
  const need = remainingPomodoros(task) * MINUTES_PER_POMODORO;
  for (let i = 0; i < SEARCH_DAYS; i++) {
    const day = addDays(from, i);
    if ((load.get(day) ?? 0) + need <= capacityOn(day, ctx)) return day;
  }
  return from;
}

/**
 * Tarefas em risco: atrasadas, ou que vencem hoje ou amanhã e ainda nem começaram. Cada uma vem com um dia sugerido
 * para replanejar. Tarefa bloqueada por outra que ainda está aberta não é "culpa" de quem a tem: fica de fora.
 */
export function atRisk(tasks: PlanTask[], ctx: PlanContext): RiskItem[] {
  const items: RiskItem[] = [];
  for (const task of tasks.filter(isOpen)) {
    const days = daysUntilDue(task, ctx);
    if (days === null) continue;
    if (days < 0) {
      items.push({
        task,
        kind: 'overdue',
        reason: days === -1 ? 'Atrasada há 1 dia' : `Atrasada há ${-days} dias`,
        suggestedDay: suggestDay(task, tasks, ctx.today, ctx),
      });
    } else if (days <= 1 && !isStarted(task) && !isBlocked(task, ctx)) {
      items.push({
        task,
        kind: 'due-soon',
        reason: days === 0 ? 'Vence hoje e ainda não começou' : 'Vence amanhã e ainda não começou',
        suggestedDay: suggestDay(task, tasks, addDays(ctx.today, days + 1), ctx),
      });
    }
  }
  return items.sort(
    (a, b) =>
      Number(b.kind === 'overdue') - Number(a.kind === 'overdue') ||
      (daysUntilDue(a.task, ctx) ?? 0) - (daysUntilDue(b.task, ctx) ?? 0),
  );
}

/**
 * De 1 a 3 blocos de execução para hoje: as melhores tarefas, na ordem, enchendo a capacidade do dia em pomodoros. Um
 * bloco leva os pomodoros que faltam da tarefa, limitados ao que ainda cabe no dia (mas ao menos 1).
 */
export function suggestBlocks(tasks: PlanTask[], ctx: PlanContext, max: number = MAX_BLOCKS): Block[] {
  let left = Math.floor(capacityToday(ctx) / MINUTES_PER_POMODORO);
  const blocks: Block[] = [];
  for (const item of topForToday(tasks, ctx, TOP_LIMIT * 2)) {
    if (blocks.length >= max || left < 1) break;
    const pomodoros = Math.min(remainingPomodoros(item.task), left);
    blocks.push({ task: item.task, pomodoros, reasons: item.reasons });
    left -= pomodoros;
  }
  return blocks;
}

/** O plano completo do dia. */
export function buildDayPlan(all: PlanTask[], ctx: PlanContext): DayPlan {
  const away = ctx.away?.spanOn(ctx.today) ?? null;
  const tasks = away ? [] : all;
  return {
    date: ctx.today,
    capacityMinutes: away ? 0 : capacityToday(ctx),
    baseCapacityMinutes: ctx.capacityMinutes,
    top: topForToday(tasks, ctx),
    blocks: suggestBlocks(tasks, ctx),
    risks: atRisk(tasks, ctx),
    today: minimalToday(tasks, ctx, ctx.todayMax ?? MINIMAL_TODAY_MAX),
    lightDay: lightDayView(tasks, ctx),
    lightWeek: ctx.lightWeek ?? null,
    cycleDay: cycleDayOn(ctx.cycleSchedule, ctx.today),
    flowHint: ctx.flowTarget
      ? {
          zone: ctx.flowTarget.zone,
          summary: ctx.flowTarget.summary,
          detail: ctx.flowTarget.detail,
          dailyGoalFactor: ctx.flowTarget.dailyGoalFactor,
        }
      : null,
    away,
  };
}
