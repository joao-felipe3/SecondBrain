export const SUGGESTION_KINDS = ['session', 'step', 'task'] as const;
export type SuggestionKind = (typeof SUGGESTION_KINDS)[number];

export const SUGGESTION_STATUSES = ['pending', 'accepted', 'edited', 'discarded', 'expired'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const SUGGESTION_TUNING = {
  /** Sem resposta depois disto, a sugestão some sem efeito. */
  expireDays: 7,
  /** Menos que isto não vale uma pergunta. */
  minSessionMinutes: 5,
  /** Uma sessão sugerida ou ajustada não passa disto. */
  maxSessionHours: 12,
  maxReason: 160,
} as const;

/** Sugestão feita antes deste dia já expirou. */
export const expiredBefore = (now: Date): Date =>
  new Date(now.getTime() - SUGGESTION_TUNING.expireDays * 86_400_000);

export function validRange(startedAt: Date, endedAt: Date, now: Date): boolean {
  const from = startedAt.getTime();
  const to = endedAt.getTime();
  return (
    Number.isFinite(from) &&
    Number.isFinite(to) &&
    to > from &&
    to <= now.getTime() + 60_000 &&
    to - from <= SUGGESTION_TUNING.maxSessionHours * 3_600_000
  );
}

export const clampConfidence = (value: number): number =>
  Number.isFinite(value) ? Math.min(1, Math.max(0, value)) : 0;
