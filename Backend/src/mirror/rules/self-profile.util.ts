// O que a pessoa conta de si (Fase 15B, item 27): três perguntas, todas opcionais. Regras puras.

export const GOAL_MAX = 120;

/** O que mais atrapalha a rotina. Categorias, sem texto livre: a causa pode ser íntima, e o app não precisa dela. */
export const LIMITS = ['little-time', 'changing-hours', 'irregular-sleep', 'interruptions'] as const;
export type Limit = (typeof LIMITS)[number];

/** Quando a pessoa acha que rende mais. */
export const BEST_TIMES = ['dawn', 'morning', 'afternoon', 'night', 'varies'] as const;
export type BestTime = (typeof BEST_TIMES)[number];

export interface SelfProfileView {
  goal: string | null;
  limits: Limit[];
  bestTime: BestTime | null;
}

export interface SelfProfileInput {
  goal?: string | null;
  limits?: readonly string[] | null;
  bestTime?: string | null;
}

/** Só valores conhecidos, na ordem da lista e sem repetir. `null`: não sobrou resposta nenhuma. */
export function cleanSelfProfile(input: SelfProfileInput): SelfProfileView | null {
  const goal = String(input.goal ?? '').trim() || null;
  const limits = LIMITS.filter((limit) => input.limits?.includes(limit));
  const bestTime = BEST_TIMES.find((time) => time === input.bestTime) ?? null;
  return goal || limits.length || bestTime ? { goal, limits, bestTime } : null;
}
