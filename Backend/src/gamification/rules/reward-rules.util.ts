// Motor de regras da economia do jogo (Fase 6). Funções puras e versionadas: mesmo evento, mesmas regras, mesmo
// resultado. Nada de IA aqui. Todos os números de balanceamento ficam em `REWARD_TUNING`; não espalhe constantes
// pelo código.

/** Sobe quando uma regra muda o resultado de um mesmo evento; cada lançamento guarda a versão que o gerou. */
export const RULES_VERSION = 1;

/** Números de balanceamento (provisórios). Os testes verificam comportamento, não estes valores exatos. */
export const REWARD_TUNING = {
  /** XP de qualquer tarefa concluída, antes dos fatores. */
  taskBaseXp: 10,
  /** XP por ponto de dificuldade (0 a 5). */
  xpPerDifficulty: 8,
  /** XP por ponto de prioridade (1 a 4). */
  xpPerPriority: 3,
  /** XP por pomodoro feito na tarefa (o esforço real conta mais que o planejado). */
  xpPerPomodoroDone: 5,
  /** Pomodoros que contam por tarefa (acima disso não rende mais). */
  maxPomodorosCounted: 8,
  /** Bônus de tarefa-chave (marco ou onda de projeto), como fração do XP. */
  keyTaskBonus: 0.2,
  /** Moedas = XP × esta fração, arredondado. */
  coinsPerXp: 0.2,

  /** Tarefas triviais por dia que rendem o valor cheio; da próxima em diante o retorno decresce. */
  trivialFreePerDay: 3,
  /** Quanto cada trivial a mais perde (fração do valor). */
  trivialDecayStep: 0.25,
  /** O retorno nunca cai abaixo desta fração. */
  trivialFloor: 0.2,

  /** XP por minuto de foco completo. */
  focusXpPerMinute: 0.6,
  /** Trabalho sem cronômetro, confirmado pela pessoa: metade do XP do foco, sem moedas. */
  trackedXpFactor: 0.5,
  /** Moedas por minuto de foco completo. */
  focusCoinsPerMinute: 0.1,
  /** Foco interrompido rende esta fração, se durou pelo menos `focusMinMinutes`. */
  focusInterruptedFactor: 0.5,
  focusMinMinutes: 5,
  /** Sprint de 2 minutos ("começar em 2 minutos"). */
  sprintXp: 2,

  /**
   * Curva de nível (decisão de 05/12/2026, a mesma da arte do herói): para ir do nível n ao n+1 são
   * `round(levelBaseXp × n^levelExponent)` de XP (100, 255, 441, 652...). O Frontend confere a mesma tabela.
   */
  levelBaseXp: 100,
  levelExponent: 1.35,

  /** HP máximo e inicial. */
  maxHp: 100,
  /** HP recuperado por tarefa concluída e por foco completo (o HP sobe com ação, nunca passa do máximo). */
  hpRecoverPerTask: 3,
  hpRecoverPerFocus: 1,
} as const;

export type RewardTuning = { readonly [K in keyof typeof REWARD_TUNING]: number };

/** Pesos ajustáveis nas configurações, em % (100 = padrão, 0 ignora o fator, 200 dobra). */
export interface RewardWeights {
  effort: number;
  focus: number;
}

export const DEFAULT_REWARD_WEIGHTS: RewardWeights = { effort: 100, focus: 100 };

/** O que a regra precisa saber de uma tarefa concluída. */
export interface TaskRewardInput {
  difficulty?: number | null;
  priority?: number | null;
  pomodorosPlanned?: number | null;
  pomodorosDid?: number | null;
  /** Marco ou onda de projeto. */
  isKeyTask?: boolean;
  /** Triviais já concluídas no mesmo dia local, antes desta. */
  trivialsEarlierToday?: number;
  /** Quest ou Upkeep (Fase 9). */
  taskKind?: 'quest' | 'upkeep';
}

export interface FocusRewardInput {
  kind: 'focus' | 'sprint' | 'short-break' | 'long-break' | 'maker';
  actualSeconds: number;
  completed: boolean;
}

/** Ganho proposto por uma regra, com a explicação em português (o usuário vê "por que ganhei isso"). */
export interface Reward {
  xp: number;
  coins: number;
  hp: number;
  explanation: string[];
}

export const emptyReward = (): Reward => ({ xp: 0, coins: 0, hp: 0, explanation: [] });

const num = (value: unknown, min: number, max: number): number => {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
};

const weight = (value: number | undefined) => num(value ?? 100, 0, 200) / 100;

/** Tarefa sem dificuldade, de no máximo um pomodoro: conta para o retorno decrescente (anti-gaming). */
export function isTrivialTask(input: TaskRewardInput): boolean {
  const difficulty = num(input.difficulty, 0, 5);
  const planned = num(input.pomodorosPlanned, 0, 99);
  const did = num(input.pomodorosDid, 0, 99);
  return difficulty <= 1 && planned <= 1 && did <= 1;
}

/** Fração do valor que a próxima trivial do dia rende (1 nas primeiras, depois decresce até o piso). */
export function trivialFactor(
  trivialsEarlierToday: number,
  tuning: RewardTuning = REWARD_TUNING,
): number {
  const extra = Math.max(0, Math.floor(trivialsEarlierToday) + 1 - tuning.trivialFreePerDay);
  return Math.max(tuning.trivialFloor, 1 - extra * tuning.trivialDecayStep);
}

/** XP e moedas de uma tarefa concluída: dificuldade, prioridade e esforço real valem mais que volume. */
export function rewardForTask(
  input: TaskRewardInput,
  weights: RewardWeights = DEFAULT_REWARD_WEIGHTS,
  tuning: RewardTuning = REWARD_TUNING,
): Reward {
  const difficulty = num(input.difficulty, 0, 5);
  const priority = num(input.priority, 0, 4);
  const pomodoros = num(input.pomodorosDid, 0, tuning.maxPomodorosCounted);
  const explanation: string[] = [];

  const effortXp =
    (difficulty * tuning.xpPerDifficulty + priority * tuning.xpPerPriority) * weight(weights.effort);
  const focusXp = pomodoros * tuning.xpPerPomodoroDone * weight(weights.focus);
  let xp = tuning.taskBaseXp + effortXp + focusXp;
  explanation.push('Tarefa concluída');
  if (difficulty >= 3) explanation.push('Tarefa difícil');
  if (pomodoros > 0) explanation.push(`${pomodoros} pomodoro(s) de esforço`);

  if (input.isKeyTask) {
    xp *= 1 + tuning.keyTaskBonus;
    explanation.push('Tarefa-chave do projeto');
  }

  if (isTrivialTask(input)) {
    const factor = trivialFactor(input.trivialsEarlierToday ?? 0, tuning);
    if (factor < 1) {
      xp *= factor;
      explanation.push('Muitas tarefas triviais hoje: retorno menor');
    }
  }

  const roundedXp = Math.max(1, Math.round(xp));
  return {
    xp: roundedXp,
    coins: Math.round(roundedXp * tuning.coinsPerXp),
    hp: tuning.hpRecoverPerTask,
    explanation,
  };
}

/** XP e moedas de uma sessão do pomodoro. Pausas não rendem; foco curto demais e interrompido também não. */
export function rewardForFocus(
  input: FocusRewardInput,
  weights: RewardWeights = DEFAULT_REWARD_WEIGHTS,
  tuning: RewardTuning = REWARD_TUNING,
): Reward {
  if (input.kind === 'short-break' || input.kind === 'long-break') return emptyReward();
  if (input.kind === 'sprint') {
    return { xp: tuning.sprintXp, coins: 0, hp: 0, explanation: ['Começou em 2 minutos'] };
  }

  const minutes = num(input.actualSeconds, 0, 3 * 60 * 60) / 60;
  if (!input.completed && minutes < tuning.focusMinMinutes) return emptyReward();

  const factor = (input.completed ? 1 : tuning.focusInterruptedFactor) * weight(weights.focus);
  const xp = Math.round(minutes * tuning.focusXpPerMinute * factor);
  const coins = Math.round(minutes * tuning.focusCoinsPerMinute * factor);
  if (xp <= 0 && coins <= 0) return emptyReward();
  return {
    xp,
    coins,
    hp: input.completed ? tuning.hpRecoverPerFocus : 0,
    explanation: [input.completed ? 'Foco completo' : 'Foco interrompido (vale metade)'],
  };
}

/** XP do tempo sem cronômetro que a pessoa confirmou (Fase 15A). */
export function xpForTracked(
  seconds: number,
  weights: RewardWeights = DEFAULT_REWARD_WEIGHTS,
  tuning: RewardTuning = REWARD_TUNING,
): number {
  const minutes = num(seconds, 0, 12 * 60 * 60) / 60;
  return Math.round(minutes * tuning.focusXpPerMinute * tuning.trackedXpFactor * weight(weights.focus));
}

// ------------------------------------------------------------------------------------------------ nível

/** XP para passar do nível `level` ao seguinte. */
export function xpToNextLevel(level: number, tuning: RewardTuning = REWARD_TUNING): number {
  return Math.round(tuning.levelBaseXp * Math.pow(Math.max(1, Math.floor(level)), tuning.levelExponent));
}

/** XP total para chegar ao nível `level` (nível 1 = 0). */
export function xpForLevel(level: number, tuning: RewardTuning = REWARD_TUNING): number {
  const n = Math.max(1, Math.floor(level));
  let total = 0;
  for (let k = 1; k < n; k += 1) total += xpToNextLevel(k, tuning);
  return total;
}

/** Nível de quem tem `xp` de XP total. */
export function levelForXp(xp: number, tuning: RewardTuning = REWARD_TUNING): number {
  let rest = Math.max(0, Math.floor(Number(xp) || 0));
  let level = 1;
  while (rest >= xpToNextLevel(level, tuning)) {
    rest -= xpToNextLevel(level, tuning);
    level += 1;
  }
  return level;
}

export interface LevelProgress {
  level: number;
  /** XP acumulado dentro do nível atual. */
  xpIntoLevel: number;
  /** XP que o nível atual pede no total (do início dele ao próximo). */
  xpForNextLevel: number;
  /** Quanto falta para o próximo nível. */
  xpToNext: number;
}

export function levelProgress(xp: number, tuning: RewardTuning = REWARD_TUNING): LevelProgress {
  const total = Math.max(0, Number(xp) || 0);
  const level = levelForXp(total, tuning);
  const start = xpForLevel(level, tuning);
  const next = xpForLevel(level + 1, tuning);
  return {
    level,
    xpIntoLevel: total - start,
    xpForNextLevel: next - start,
    xpToNext: next - total,
  };
}
