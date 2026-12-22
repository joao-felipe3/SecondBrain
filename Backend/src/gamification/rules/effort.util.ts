// Regras puras do esforço percebido (Fase 14, itens 11, 12 e 16 a 19): quanto cada tarefa cansa, o que ela gasta de
// Energia e como as respostas da pessoa corrigem a estimativa. Os números ficam todos em `EFFORT_TUNING`.

export const EFFORT_TUNING = {
  /** Custo = horas × RPE × 2: 5 h no esforço máximo gastam os 100 pontos. */
  costPerRpeHour: 2,
  base: { easy: 3, medium: 5, hard: 7, upkeep: 2 },
  hardDifficulty: 3,
  /** RPE a partir do qual a missão é pesada, e até o qual é leve. */
  heavyRpe: 7,
  lightRpe: 4,
  /** Com esta soma de respostas parecidas, elas pesam metade. */
  priorWeight: 3,
  /** Quanto vale uma resposta de outra tag, outro período ou outra duração. */
  otherTag: 0.25,
  otherPeriod: 0.5,
  otherDuration: 0.5,
  /** "Mais leve" e "mais pesada" contam como uma resposta a esta distância da previsão. */
  nudge: 2,
  minMinutesToAsk: 25,
  asksPerDay: 5,
  /** Respostas mais recentes que entram na conta. */
  historySize: 200,
  periodHours: 6,
} as const;

export const EFFORT_PERIODS = [0, 1, 2, 3] as const;

export type EffortTaskKind = 'quest' | 'upkeep';

export interface EffortFacts {
  taskKind: EffortTaskKind;
  difficulty: number | null;
  /** As etiquetas da tarefa; sem nenhuma, o projeto faz as vezes de uma. */
  tags: string[];
}

export interface EffortSituation extends EffortFacts {
  minutes: number;
  /** Bloco de 6 h do dia local (0 a 3). */
  period: number;
}

export interface EffortAnswer extends EffortSituation {
  rpe: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
export const clampRpe = (n: number) => Math.min(10, Math.max(1, n));

const textOf = (value: unknown): string =>
  typeof value === 'string' ? value.trim().toLowerCase().replace(/^#+/, '') : '';

/** O que a estimativa lê de uma tarefa (o documento do Mongo ou um objeto simples). */
export function effortFacts(task: Record<string, unknown>): EffortFacts {
  const themes: unknown[] = Array.isArray(task.themeTag) ? task.themeTag : [task.themeTag];
  const tags = [...new Set([...themes, task.contextTag].map(textOf).filter(Boolean))];
  const project = task.project as { toString(): string } | null | undefined;
  if (!tags.length && project) tags.push(`project:${project.toString()}`);
  const difficulty = Number(task.difficult ?? NaN);
  return {
    taskKind: task.kind === 'upkeep' ? 'upkeep' : 'quest',
    difficulty: Number.isFinite(difficulty) ? difficulty : null,
    tags,
  };
}

const isHard = (facts: EffortFacts) =>
  facts.taskKind === 'quest' && (facts.difficulty ?? 0) >= EFFORT_TUNING.hardDifficulty;

/** Ponto de partida, antes de qualquer resposta. Sem dificuldade informada, vale a média. */
export function baseRpe(facts: EffortFacts): number {
  const { base } = EFFORT_TUNING;
  if (facts.taskKind === 'upkeep') return base.upkeep;
  if (isHard(facts)) return base.hard;
  return facts.difficulty !== null && facts.difficulty <= 1 ? base.easy : base.medium;
}

export const periodOfMinute = (minute: number): number =>
  Math.min(3, Math.max(0, Math.floor(minute / 60 / EFFORT_TUNING.periodHours)));

/** Curta (até 30 min), média (até 90 min) ou longa. */
const durationBand = (minutes: number) => (minutes <= 30 ? 0 : minutes <= 90 ? 1 : 2);

function similarity(a: EffortSituation, b: EffortSituation): number {
  if (a.taskKind !== b.taskKind) return 0;
  const t = EFFORT_TUNING;
  // as tarefas sem etiqueta nem projeto formam um grupo só
  const sameTag = a.tags.length ? a.tags.some((tag) => b.tags.includes(tag)) : !b.tags.length;
  return (
    (sameTag ? 1 : t.otherTag) *
    (a.period === b.period ? 1 : t.otherPeriod) *
    (durationBand(a.minutes) === durationBand(b.minutes) ? 1 : t.otherDuration)
  );
}

/**
 * RPE previsto: o ponto de partida mais o quanto a pessoa costuma se afastar dele em tarefas parecidas. Poucas
 * respostas mexem pouco.
 */
export function estimateRpe(target: EffortSituation, answers: readonly EffortAnswer[]): number {
  let weight = 0;
  let sum = 0;
  for (const answer of answers) {
    const w = similarity(target, answer);
    weight += w;
    sum += w * (answer.rpe - baseRpe(answer));
  }
  return round1(clampRpe(baseRpe(target) + sum / (weight + EFFORT_TUNING.priorWeight)));
}

export function effortCost(minutes: number, rpe: number): number {
  const cost = (Math.max(0, minutes) / 60) * rpe * EFFORT_TUNING.costPerRpeHour;
  return Math.min(100, Math.round(cost));
}

export const isHeavy = (facts: EffortFacts, rpe: number): boolean =>
  isHard(facts) || rpe >= EFFORT_TUNING.heavyRpe;

export const isLight = (facts: EffortFacts, rpe: number): boolean =>
  !isHard(facts) && rpe <= EFFORT_TUNING.lightRpe;
