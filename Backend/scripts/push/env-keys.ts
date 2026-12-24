/** Mexe só no texto do `.env`, para dar para testar sem arquivo. */
const lineOf = (name: string) => new RegExp(`^[ \\t]*${name}[ \\t]*=[ \\t]*(.*)$`, 'm');

export function envValue(text: string, name: string): string {
  const raw = lineOf(name).exec(text)?.[1]?.trim() ?? '';
  return raw.replace(/^(['"])(.*)\1$/, '$2').trim();
}

/** Preenche as variáveis que já existem e acrescenta as outras no fim. O resto do arquivo não muda. */
export function withEnvValues(text: string, values: Record<string, string>): string {
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  let next = text;
  for (const [name, value] of Object.entries(values)) {
    const line = `${name}=${value}`;
    if (lineOf(name).test(next)) next = next.replace(lineOf(name), () => line);
    else next = `${next}${next && !next.endsWith('\n') ? eol : ''}${line}${eol}`;
  }
  return next;
}

/** O contato vai junto de cada aviso para o serviço do navegador. A Apple recusa um que não seja e-mail ou site. */
export function contactOf(answer: string): string | null {
  const text = answer.trim();
  if (/^https:\/\/[^\s/]+\.[^\s]+$/.test(text)) return text;
  const email = text.replace(/^mailto:/i, '');
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? `mailto:${email}` : null;
}
