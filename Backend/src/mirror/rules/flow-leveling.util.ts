// Nivelamento dinâmico para Flow (Fase 16, itens 18 e 21): calibra desafio e meta pelo histórico e pelas correções
// "foi fácil / na medida / foi difícil", em regras puras e auditáveis (sem IA e sem caixa-preta).

export const FLOW_VERDICTS = ['easy', 'right', 'hard'] as const;
export type FlowVerdict = (typeof FLOW_VERDICTS)[number];

export const FLOW_ZONES = ['learning', 'bored', 'flow', 'anxious'] as const;
export type FlowZone = (typeof FLOW_ZONES)[number];

export const FLOW_LEVELING_TUNING = {
  version: 1,
  /** Janela de leitura do histórico, em dias. */
  windowDays: 28,
  /** Um sinal desta idade vale metade de um de hoje. */
  halfLifeDays: 14,
  /** Mínimo de sinais antes de sugerir ajuste. */
  minSignals: 5,
  /** Faixa de índice (-1 fácil demais … +1 puxado demais). */
  boredThreshold: -0.35,
  anxiousThreshold: 0.35,
  /** Peso relativo de cada tipo de sinal. */
  weights: { feedback: 1.5, rpe: 1, friction: 0.6 },
  /** Ajuste sugerido na meta diária conforme a zona. */
  dailyGoalFactor: { learning: 1, bored: 1.1, flow: 1, anxious: 0.85 },
  minDifficulty: 1,
  maxDifficulty: 4,
  /** Mínimo de feedbacks na mesma dificuldade para comentar sobre ela. */
  minDifficultySamples: 3,
} as const;

export type FlowSignalSource = 'feedback' | 'rpe' | 'friction';

export interface FlowSignalInput {
  source: FlowSignalSource;
  /** -1 (fácil demais) a +1 (difícil demais); 0 = na medida. */
  value: number;
  at: Date;
  difficulty?: number | null;
  verdict?: FlowVerdict;
}

export interface FlowAuditSignal {
  source: FlowSignalSource;
  effect: 'easier' | 'harder' | 'balanced';
  label: string;
}

export interface FlowDifficultyBand {
  min: number;
  max: number;
}

export interface FlowLevelingEvaluation {
  version: number;
  zone: FlowZone;
  /** Índice ponderado em [-1, 1]; negativo = fácil demais, positivo = puxado demais. */
  score: number;
  signalCount: number;
  minSignals: number;
  dailyGoalFactor: number;
  recommendedDifficulty: FlowDifficultyBand;
  summary: string;
  advice: string;
  whyDetail: string;
  signals: FlowAuditSignal[];
  counts: {
    easy: number;
    right: number;
    hard: number;
    totalFeedback: number;
    rpeSamples: number;
    frictionSamples: number;
  };
  difficultyNote: string | null;
}

const DAY_MS = 86_400_000;

export function feedbackScore(verdict: FlowVerdict): number {
  if (verdict === 'easy') return -1;
  if (verdict === 'hard') return 1;
  return 0;
}

/** Converte RPE (1 a 10) em sinal de desafio (-0.8 fácil, 0 na medida, +0.8 puxado). */
export function rpeFlowScore(rpe: number): number {
  if (rpe <= 3) return -0.8;
  if (rpe >= 8) return 0.8;
  return 0;
}

const clampDifficulty = (n: number): number =>
  Math.min(
    FLOW_LEVELING_TUNING.maxDifficulty,
    Math.max(FLOW_LEVELING_TUNING.minDifficulty, Math.round(n)),
  );

function difficultyRangeFor(zone: FlowZone, signals: readonly FlowSignalInput[]): FlowDifficultyBand {
  const comfortable = signals.filter(
    (s) => s.difficulty != null && s.difficulty >= 1 && s.difficulty <= 4 && Math.abs(s.value) <= 0.2,
  );
  const allWithDiff = signals.filter(
    (s) => s.difficulty != null && s.difficulty >= 1 && s.difficulty <= 4,
  );
  const sample = comfortable.length ? comfortable : allWithDiff;
  const anchor = sample.length
    ? sample.reduce((sum, s) => sum + (s.difficulty ?? 2), 0) / sample.length
    : 2;
  const center = clampDifficulty(anchor);
  if (zone === 'bored') {
    const min = clampDifficulty(center);
    return { min, max: clampDifficulty(min + 1) };
  }
  if (zone === 'anxious') {
    const max = clampDifficulty(center);
    return { min: clampDifficulty(max - 1), max };
  }
  return { min: clampDifficulty(center - 1), max: clampDifficulty(center + 1) };
}

function difficultyCalibrationNote(signals: readonly FlowSignalInput[]): string | null {
  const byDiff = new Map<number, { easy: number; hard: number; total: number }>();
  for (const s of signals) {
    if (s.source !== 'feedback' || !s.verdict || !s.difficulty) continue;
    const d = clampDifficulty(s.difficulty);
    const entry = byDiff.get(d) ?? { easy: 0, hard: 0, total: 0 };
    entry.total += 1;
    if (s.verdict === 'easy') entry.easy += 1;
    if (s.verdict === 'hard') entry.hard += 1;
    byDiff.set(d, entry);
  }
  for (const [level, stat] of [...byDiff.entries()].sort((a, b) => b[1].total - a[1].total)) {
    if (stat.total < FLOW_LEVELING_TUNING.minDifficultySamples) continue;
    if (stat.easy / stat.total >= 0.65) {
      return `Tarefas Nv. ${level} pareceram fáceis (${stat.easy} de ${stat.total}): vale experimentar o próximo degrau.`;
    }
    if (stat.hard / stat.total >= 0.65) {
      return `Tarefas Nv. ${level} pesaram bastante (${stat.hard} de ${stat.total}): vale quebrar em passos menores.`;
    }
  }
  return null;
}

function auditSignalsOf(
  signals: readonly FlowSignalInput[],
  counts: FlowLevelingEvaluation['counts'],
): FlowAuditSignal[] {
  const out: FlowAuditSignal[] = [];
  if (counts.hard > 0) {
    out.push({
      source: 'feedback',
      effect: 'harder',
      label: `${counts.hard} ${counts.hard === 1 ? 'tarefa marcada' : 'tarefas marcadas'} como “foi difícil”`,
    });
  }
  if (counts.easy > 0) {
    out.push({
      source: 'feedback',
      effect: 'easier',
      label: `${counts.easy} ${counts.easy === 1 ? 'tarefa marcada' : 'tarefas marcadas'} como “foi fácil”`,
    });
  }
  if (counts.right > 0) {
    out.push({
      source: 'feedback',
      effect: 'balanced',
      label: `${counts.right} ${counts.right === 1 ? 'tarefa marcada' : 'tarefas marcadas'} como “na medida”`,
    });
  }
  const rpeHigh = signals.filter((s) => s.source === 'rpe' && s.value > 0).length;
  const rpeLow = signals.filter((s) => s.source === 'rpe' && s.value < 0).length;
  if (rpeHigh > 0) {
    out.push({
      source: 'rpe',
      effect: 'harder',
      label: `${rpeHigh} ${rpeHigh === 1 ? 'missão recente' : 'missões recentes'} com esforço alto (RPE ≥ 8)`,
    });
  }
  if (rpeLow > 0) {
    out.push({
      source: 'rpe',
      effect: 'easier',
      label: `${rpeLow} ${rpeLow === 1 ? 'missão recente' : 'missões recentes'} com esforço baixo (RPE ≤ 3)`,
    });
  }
  const hardFriction = signals.filter((s) => s.source === 'friction' && s.value > 0).length;
  if (hardFriction > 0) {
    out.push({
      source: 'friction',
      effect: 'harder',
      label: `${hardFriction} ${hardFriction === 1 ? 'tarefa recente' : 'tarefas recentes'} com adiamentos ou estouro de tempo`,
    });
  }
  return out;
}

function zoneTexts(zone: FlowZone, missing: number, band: FlowDifficultyBand) {
  const range = band.min === band.max ? `Nv. ${band.min}` : `Nv. ${band.min} a ${band.max}`;
  if (zone === 'learning') {
    return {
      summary: `Aprendendo seu ponto de Flow (faltam ${missing} ${missing === 1 ? 'sinal' : 'sinais'}).`,
      advice: 'Ao concluir uma tarefa, marque “Foi fácil”, “Na medida” ou “Foi difícil” para calibrar.',
    };
  }
  if (zone === 'bored') {
    return {
      summary: 'Ritmo abaixo do desafio ideal (risco de tédio).',
      advice: `Sugestão: incluir uma missão mais desafiadora (${range}) ou subir ~10% a meta de foco de hoje.`,
    };
  }
  if (zone === 'anxious') {
    return {
      summary: 'Ritmo puxado demais (risco de sobrecarga).',
      advice: `Sugestão: aliviar ~15% da meta hoje, priorizar missões ${range} e quebrar as grandes em passos curtos.`,
    };
  }
  return {
    summary: 'Você está na zona de Flow.',
    advice: `Desafio equilibrado (${range}). Mantenha a carga atual e ajuste se o dia pesar.`,
  };
}

/** Avalia o nível de Flow atual a partir de sinais recentes (últimos `windowDays` dias). */
export function evaluateFlowLeveling(
  rawSignals: readonly FlowSignalInput[],
  now: Date = new Date(),
): FlowLevelingEvaluation {
  const T = FLOW_LEVELING_TUNING;
  const cutoff = now.getTime() - T.windowDays * DAY_MS;
  const signals = rawSignals.filter((s) => s.at.getTime() >= cutoff);

  const counts = {
    easy: 0,
    right: 0,
    hard: 0,
    totalFeedback: 0,
    rpeSamples: 0,
    frictionSamples: 0,
  };
  let weightedSum = 0;
  let totalWeight = 0;

  for (const s of signals) {
    if (s.source === 'feedback' && s.verdict) {
      counts.totalFeedback += 1;
      counts[s.verdict] += 1;
    } else if (s.source === 'rpe') {
      counts.rpeSamples += 1;
    } else if (s.source === 'friction') {
      counts.frictionSamples += 1;
    }
    const ageDays = Math.max(0, now.getTime() - s.at.getTime()) / DAY_MS;
    const w = T.weights[s.source] * 0.5 ** (ageDays / T.halfLifeDays);
    weightedSum += s.value * w;
    totalWeight += w;
  }

  const score = totalWeight > 0 ? Math.round((weightedSum / totalWeight) * 100) / 100 : 0;
  const zone: FlowZone =
    signals.length < T.minSignals
      ? 'learning'
      : score <= T.boredThreshold
        ? 'bored'
        : score >= T.anxiousThreshold
          ? 'anxious'
          : 'flow';

  const recommendedDifficulty = difficultyRangeFor(zone, signals);
  const missing = Math.max(0, T.minSignals - signals.length);
  const { summary, advice } = zoneTexts(zone, missing, recommendedDifficulty);
  const auditSignals = auditSignalsOf(signals, counts);
  const difficultyNote = difficultyCalibrationNote(signals);
  const whyDetail = auditSignals.length
    ? `${summary} Sinais: ${auditSignals.map((a) => a.label).join('; ')}.`
    : summary;

  return {
    version: T.version,
    zone,
    score,
    signalCount: signals.length,
    minSignals: T.minSignals,
    dailyGoalFactor: T.dailyGoalFactor[zone],
    recommendedDifficulty,
    summary,
    advice,
    whyDetail,
    signals: auditSignals,
    counts,
    difficultyNote,
  };
}

/** A dificuldade desta tarefa combina com o ajuste sugerido pelo Flow? */
export function matchesFlowTarget(
  difficulty: number | undefined,
  target: { zone: FlowZone; recommendedDifficulty: FlowDifficultyBand } | null | undefined,
): 'stretch' | 'ease' | null {
  if (!target || difficulty === undefined || !Number.isFinite(difficulty)) return null;
  const d = clampDifficulty(difficulty);
  if (target.zone === 'bored' && d >= target.recommendedDifficulty.max) return 'stretch';
  if (target.zone === 'anxious' && d <= target.recommendedDifficulty.min) return 'ease';
  return null;
}
