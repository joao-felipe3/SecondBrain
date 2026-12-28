// O que ajuda quando você trava (Fase 16, itens 14, 15, 16, 19 e 20): bandit com Thompson sampling e função de
// recompensa configurável por feature flags (ADR-034 e ADR-048), em regras puras.
import { isVague } from '../../journal/rules/moment-facts.util';
import {
  DEFAULT_LEARNING_REWARD,
  hasActiveRewardSignal,
  type LearningRewardConfig,
  type RewardSignalKey,
} from '../../settings/learning-reward';
import type { Way } from './debrief.util';
import { PATTERN_TUNING } from './patterns.util';

export const START_LEARNING = {
  /** Vai junto de cada escolha guardada: diz com qual regra o jeito foi destacado. */
  version: 1,
  windowDays: 180,
  /** Uma resposta desta idade vale metade de uma de hoje. */
  halfLifeDays: 60,
  /** As outras situações valem, juntas, no máximo estas respostas. */
  borrowed: 4,
  /** Antes disto, nada é chamado de "o que mais ajudou". */
  minAnswers: 8,
  minPerWay: 4,
  /** E a vantagem precisa passar da incerteza, em desvios-padrão: jeitos parecidos não geram afirmação. */
  clearLead: 1,
  /** A partir daqui o aprendizado precisa ganhar da ordem fixa por esta diferença, ou para de destacar. */
  judgeAt: 20,
  minGain: 0.1,
  /** Janelas dos sinais comportamentais (em horas, ADR-048). */
  completeWindowHours: 24,
  postponeWindowHours: 48,
  ignoreAfterHours: 24,
} as const;

/** No máximo três: com poucas respostas, cada situação a mais atrasa o aprendizado. */
export const START_SITUATIONS = ['tired', 'vague', 'usual'] as const;
export type StartSituation = (typeof START_SITUATIONS)[number];

export interface StartAnswer {
  way: Way;
  /** `null` quando a pessoa não respondeu "Ajudou?", mas pode haver sinal comportamental (concluiu, adiou, ignorou). */
  helped: boolean | null;
  situation: StartSituation;
  at: Date;
  completedSameDay?: boolean;
  postponedAgain?: boolean;
  dismissed?: boolean;
}

export interface WayScore {
  way: Way;
  helped: number;
  total: number;
}

export type RewardSignalsSummary = Record<RewardSignalKey, number>;

export interface StartPick {
  way: Way;
  /** `helped`: é o que mais ajudou até agora. `trying`: ainda está sendo conhecido. */
  reason: 'helped' | 'trying';
}

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MAX_EVENT_REWARD = 2;

/** Energia de 0 a 100; `null` quando não há leitura. */
export function startSituation(task: object, energy: number | null): StartSituation {
  if (energy !== null && energy < PATTERN_TUNING.lowEnergy) return 'tired';
  return isVague(task as Record<string, unknown>) ? 'vague' : 'usual';
}

/** Uma escolha dispensada ("Agora não") ou deixada sem resposta nem ação por 24 h conta como ignorada. */
export function isIgnored(answer: StartAnswer, now?: Date): boolean {
  if (answer.dismissed) return true;
  if (!now || answer.helped !== null || answer.completedSameDay || answer.postponedAgain) return false;
  return now.getTime() - answer.at.getTime() >= START_LEARNING.ignoreAfterHours * HOUR_MS;
}

/** Quanto esta observação soma em sucesso (Beta `a`) e falha (Beta `b`), segundo as flags e pesos escolhidos. */
export function rewardOf(
  answer: StartAnswer,
  config: LearningRewardConfig = DEFAULT_LEARNING_REWARD,
  now?: Date,
): { success: number; failure: number } {
  let success = 0;
  let failure = 0;
  if (config.explicitFeedback.enabled && answer.helped !== null) {
    const w = config.explicitFeedback.weight / 100;
    if (answer.helped) success += w;
    else failure += w;
  }
  if (config.completedSameDay.enabled && answer.completedSameDay) {
    success += config.completedSameDay.weight / 100;
  }
  if (config.postponedAgain.enabled && answer.postponedAgain) {
    failure += config.postponedAgain.weight / 100;
  }
  if (config.ignoredSuggestion.enabled && isIgnored(answer, now)) {
    failure += config.ignoredSuggestion.weight / 100;
  }
  return {
    success: Math.min(MAX_EVENT_REWARD, success),
    failure: Math.min(MAX_EVENT_REWARD, failure),
  };
}

/** Placar explícito de cada jeito ("Ajudou X de Y vezes"). */
export const scoresOf = (answers: readonly StartAnswer[], ways: readonly Way[]): WayScore[] =>
  ways.map((way) => {
    const mine = answers.filter((answer) => answer.way === way && answer.helped !== null);
    return { way, helped: mine.filter(({ helped }) => helped === true).length, total: mine.length };
  });

/** Quantos sinais de cada tipo foram registrados na janela, para auditoria transparente no painel. */
export function signalCounts(
  answers: readonly StartAnswer[],
  ways: readonly Way[],
  now: Date,
): RewardSignalsSummary {
  const known = answers.filter(({ way }) => ways.includes(way));
  return {
    explicitFeedback: known.filter((a) => a.helped !== null).length,
    completedSameDay: known.filter((a) => Boolean(a.completedSameDay)).length,
    postponedAgain: known.filter((a) => Boolean(a.postponedAgain)).length,
    ignoredSuggestion: known.filter((a) => isIgnored(a, now)).length,
  };
}

const activeAnswers = (
  answers: readonly StartAnswer[],
  ways: readonly Way[],
  now: Date,
  config: LearningRewardConfig,
): StartAnswer[] =>
  answers.filter((answer) => {
    if (!ways.includes(answer.way)) return false;
    const { success, failure } = rewardOf(answer, config, now);
    return success + failure > 0;
  });

/** Crença sobre um jeito, em Beta(a, b); as respostas de outras situações entram com peso limitado. */
function belief(
  answers: readonly StartAnswer[],
  way: Way,
  now: Date,
  situation?: StartSituation,
  config: LearningRewardConfig = DEFAULT_LEARNING_REWARD,
) {
  const sum = { near: [0, 0], far: [0, 0] };
  for (const answer of answers) {
    if (answer.way !== way) continue;
    const { success, failure } = rewardOf(answer, config, now);
    if (!success && !failure) continue;
    const days = Math.max(0, now.getTime() - answer.at.getTime()) / DAY_MS;
    const decay = 0.5 ** (days / START_LEARNING.halfLifeDays);
    const side = !situation || answer.situation === situation ? sum.near : sum.far;
    side[0] += success * decay;
    side[1] += failure * decay;
  }
  const far = sum.far[0] + sum.far[1];
  const share = far > START_LEARNING.borrowed ? START_LEARNING.borrowed / far : 1;
  return { a: 1 + sum.near[0] + share * sum.far[0], b: 1 + sum.near[1] + share * sum.far[1] };
}

const mean = ({ a, b }: { a: number; b: number }) => a / (a + b);

const spread = ({ a, b }: { a: number; b: number }) => (a * b) / ((a + b) ** 2 * (a + b + 1));

/** O jeito que mais ajudou, ou `null` enquanto as evidências ativas não bastam para dizer. */
export function leaderOf(
  answers: readonly StartAnswer[],
  ways: readonly Way[],
  now: Date,
  config: LearningRewardConfig = DEFAULT_LEARNING_REWARD,
): Way | null {
  if (!hasActiveRewardSignal(config)) return null;
  const known = activeAnswers(answers, ways, now, config);
  if (known.length < START_LEARNING.minAnswers) return null;
  const [first, ...others] = ways
    .map((way) => {
      const about = belief(known, way, now, undefined, config);
      const total = known.filter((answer) => answer.way === way).length;
      return { way, total, rate: mean(about), spread: spread(about) };
    })
    .sort((x, y) => y.rate - x.rate);
  if (!first || first.total < START_LEARNING.minPerWay || first.rate <= 0.5) return null;
  const clear = others.every(
    (other) =>
      first.rate - other.rate >= START_LEARNING.clearLead * Math.sqrt(first.spread + other.spread),
  );
  return clear ? first.way : null;
}

/** Destacar o melhor de cada situação ajudaria mais do que sempre começar pelo primeiro da lista? */
export function beatsFixed(
  answers: readonly StartAnswer[],
  ways: readonly Way[],
  now: Date,
  config: LearningRewardConfig = DEFAULT_LEARNING_REWARD,
): boolean {
  if (!hasActiveRewardSignal(config)) return false;
  const known = activeAnswers(answers, ways, now, config);
  if (known.length < START_LEARNING.judgeAt) return true;
  let gain = 0;
  for (const situation of START_SITUATIONS) {
    const share = known.filter((answer) => answer.situation === situation).length / known.length;
    const rates = ways.map((way) => mean(belief(known, way, now, situation, config)));
    gain += share * (Math.max(...rates) - rates[0]);
  }
  return gain >= START_LEARNING.minGain;
}

/** Números em [0, 1) tirados de um texto: a mesma folha mostra o mesmo destaque a cada leitura. */
function randomFrom(seed: string): () => number {
  let state = 0x811c9dc5;
  for (let i = 0; i < seed.length; i += 1) state = Math.imul(state ^ seed.charCodeAt(i), 0x01000193);
  // mulberry32
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 0x1_0000_0000;
  };
}

/** Gama(k, 1) para k >= 1 (Marsaglia e Tsang). */
function gamma(k: number, random: () => number): number {
  const d = k - 1 / 3;
  const c = 1 / Math.sqrt(9 * d);
  for (;;) {
    const x = Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
    const v = (1 + c * x) ** 3;
    if (v > 0 && Math.log(1 - random()) < 0.5 * x * x + d - d * v + d * Math.log(v)) return d * v;
  }
}

/**
 * O jeito a destacar: sorteia uma chance de ajudar para cada um, dentro do que já se sabe, e fica com a maior. O que
 * ajuda mais ganha quase sempre, e o pouco conhecido ainda tem a sua vez.
 */
export function pickWay(input: {
  answers: readonly StartAnswer[];
  ways: readonly Way[];
  /** Os que já não ajudaram desta vez. */
  tried: readonly Way[];
  situation: StartSituation;
  seed: string;
  now: Date;
  rewardConfig?: LearningRewardConfig;
}): StartPick | null {
  const { answers, ways, tried, situation, now, rewardConfig = DEFAULT_LEARNING_REWARD } = input;
  const open = ways.filter((way) => !tried.includes(way));
  if (open.length < 2 || !beatsFixed(answers, ways, now, rewardConfig)) return null;
  const random = randomFrom(input.seed);
  const drawn = open.map((way) => {
    const { a, b } = belief(answers, way, now, situation, rewardConfig);
    const x = gamma(a, random);
    return { way, chance: x / (x + gamma(b, random)) };
  });
  const { way } = drawn.reduce((best, next) => (next.chance > best.chance ? next : best));
  return { way, reason: way === leaderOf(answers, ways, now, rewardConfig) ? 'helped' : 'trying' };
}

/** O destaque primeiro; o que já não ajudou desta vez, por último. */
export const orderWays = (
  ways: readonly Way[],
  tried: readonly Way[],
  pick: StartPick | null,
): Way[] => {
  const rank = (way: Way) => (way === pick?.way ? 0 : tried.includes(way) ? 2 : 1);
  return [...ways].sort((x, y) => rank(x) - rank(y));
};
