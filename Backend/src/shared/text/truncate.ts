/** Texto de um valor qualquer, cortado no limite (prompts e logs). Sem regra de domínio (Fase 7, B-03). */

export function safeStringify(val: unknown): string {
  if (val === null || val === undefined) {
    return '';
  }
  if (typeof val === 'string') {
    return val;
  }
  if (
    typeof val === 'number' ||
    typeof val === 'boolean' ||
    typeof val === 'bigint' ||
    typeof val === 'symbol'
  ) {
    return String(val);
  }
  return '';
}

export function truncateText(input: unknown, maxLen: number): string | undefined {
  const s = safeStringify(input).trim();
  if (!s) return undefined;
  return s.length <= maxLen ? s : s.slice(0, maxLen) + '…';
}
