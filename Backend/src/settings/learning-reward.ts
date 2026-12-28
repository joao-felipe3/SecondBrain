// Função de recompensa configurável com feature flags (Fase 16, item 16, ADR-048). Regras puras.

export const REWARD_SIGNAL_KEYS = [
  'explicitFeedback',
  'completedSameDay',
  'postponedAgain',
  'ignoredSuggestion',
] as const;
export type RewardSignalKey = (typeof REWARD_SIGNAL_KEYS)[number];

export interface LearningRewardSignalConfig {
  enabled: boolean;
  /** Peso relativo do sinal em % (0 a 200; 100 equivale a 1 resposta padrão). */
  weight: number;
}

export type LearningRewardConfig = Record<RewardSignalKey, LearningRewardSignalConfig>;

export const LEARNING_REWARD_LIMITS = { minWeight: 0, maxWeight: 200 } as const;

/**
 * Padrão conservador (ADR-034): só a resposta explícita "Ajudou?" começa ligada. Os sinais comportamentais ficam
 * disponíveis por feature flag para ligar quando a pessoa quiser calibrar o aprendizado.
 */
export const DEFAULT_LEARNING_REWARD: LearningRewardConfig = {
  explicitFeedback: { enabled: true, weight: 100 },
  completedSameDay: { enabled: false, weight: 80 },
  postponedAgain: { enabled: false, weight: 60 },
  ignoredSuggestion: { enabled: false, weight: 30 },
};

const clampWeight = (value: unknown, fallback: number): number => {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(
    LEARNING_REWARD_LIMITS.maxWeight,
    Math.max(LEARNING_REWARD_LIMITS.minWeight, Math.round(value)),
  );
};

/** Garante um objeto completo e seguro ao ler configurações antigas ou parciais. */
export function normalizeLearningReward(
  input?: Partial<Record<RewardSignalKey, Partial<LearningRewardSignalConfig>>> | null,
): LearningRewardConfig {
  const out = {} as LearningRewardConfig;
  for (const key of REWARD_SIGNAL_KEYS) {
    const def = DEFAULT_LEARNING_REWARD[key];
    const raw = input?.[key];
    out[key] = {
      enabled: typeof raw?.enabled === 'boolean' ? raw.enabled : def.enabled,
      weight: clampWeight(raw?.weight, def.weight),
    };
  }
  return out;
}

/** Aplica um patch parcial sobre a configuração atual; retorna `undefined` se nada válido veio no pedido. */
export function sanitizeLearningReward(
  input: unknown,
  current?: Partial<Record<RewardSignalKey, Partial<LearningRewardSignalConfig>>> | null,
): LearningRewardConfig | undefined {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return undefined;
  const raw = input as Record<string, unknown>;
  const base = normalizeLearningReward(current);
  let changed = false;

  for (const key of REWARD_SIGNAL_KEYS) {
    const patch = raw[key];
    if (!patch || typeof patch !== 'object' || Array.isArray(patch)) continue;
    const item = patch as Record<string, unknown>;
    const next = { ...base[key] };
    if (typeof item.enabled === 'boolean') {
      next.enabled = item.enabled;
      changed = true;
    }
    if (typeof item.weight === 'number' && Number.isFinite(item.weight)) {
      next.weight = clampWeight(item.weight, next.weight);
      changed = true;
    }
    base[key] = next;
  }

  return changed ? base : undefined;
}

export const activeRewardFlags = (config: LearningRewardConfig): RewardSignalKey[] =>
  REWARD_SIGNAL_KEYS.filter((key) => config[key].enabled && config[key].weight > 0);

export const hasActiveRewardSignal = (config: LearningRewardConfig): boolean =>
  activeRewardFlags(config).length > 0;
