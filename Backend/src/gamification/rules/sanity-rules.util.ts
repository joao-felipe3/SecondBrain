// Regras puras da Sanidade do personagem (Fase 10, Fatia 1): faixa 0–100, respeitando Modo Gentil e penalidades.

export const SANITY_TUNING = {
  min: 0,
  max: 100,
  initial: 100,
  recoveryOnFocus: 2,
  recoveryOnQuest: 3,
} as const;

export function clampSanity(value: unknown): number {
  if (value === null || value === undefined || value === '') return SANITY_TUNING.initial;
  const n = Number(value);
  if (!Number.isFinite(n)) return SANITY_TUNING.initial;
  return Math.min(SANITY_TUNING.max, Math.max(SANITY_TUNING.min, Math.round(n)));
}

export function applySanityDelta(
  current: number,
  delta: number,
  options: { penaltiesEnabled?: boolean; gentleMode?: boolean } = {},
): number {
  const base = clampSanity(current);
  const d = Number(delta) || 0;
  if (d < 0 && (options.penaltiesEnabled === false || options.gentleMode === true)) {
    return base;
  }
  return clampSanity(base + d);
}
