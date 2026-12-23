export type AiFailureReason = 'credits' | 'rate-limit' | 'ai-error';

/** Erro de crédito (HTTP 402) ou de limite de uso, pelo que o executor do Gemini devolve. */
export function classifyAiFailure(error: unknown): AiFailureReason {
  const e = error as { status?: number; code?: string | number; message?: string } | undefined;
  const text = `${e?.status ?? ''} ${e?.code ?? ''} ${e?.message ?? ''}`;
  if (/\b402\b|payment required|billing|insufficient/i.test(text)) return 'credits';
  if (
    e?.code === 'RATE_LIMIT' ||
    e?.code === 'DAILY_BUDGET' ||
    /\b429\b|rate limit|quota|resource.?exhausted/i.test(text)
  )
    return 'rate-limit';
  return 'ai-error';
}
