/**
 * Chaves e moldes de títulos de micro-tarefa, para comparar e detectar repetição. Texto puro, sem regra de projeto:
 * moram em `shared/` porque os prompts da IA (que não importam o domínio, Fase 7, B-03) e o domínio os usam.
 */

/**
 * Remove parenthetical contents without regex (ReDoS safe)
 */
function stripParentheses(str: string): string {
  let result = '';
  let depth = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str[i];
    if (char === '(') {
      depth++;
    } else if (char === ')') {
      if (depth > 0) depth--;
    } else if (depth === 0) {
      result += char;
    }
  }
  return result;
}

/**
 * Normalize title for comparison (remove numbers, special chars, etc)
 */
export function normalizeTitle(title?: string): string {
  if (!title) return '';
  const withoutParens = stripParentheses(title.toLowerCase());
  return withoutParens
    .replace(/[0-9]+/g, '')
    .replace(/[^a-z\u00c0-\u017f\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Chave de comparação de títulos de micro-tarefas para detectar repetição: ignora caixa, acentos,
 * pontuação e contador final "(1/3)", mas mantém números ("capítulo 1" ≠ "capítulo 2").
 * Mesma regra da auditoria e do "remover repetidas" do Frontend.
 */
export function taskTitleKey(title?: string): string {
  return String(title || '')
    .trim()
    .toLowerCase()
    .replace(/\(\s*\d+\s*\/\s*\d+\s*\)\s*$/g, '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract template pattern from title (for duplicate detection)
 */
export function templateTitle(title?: string): string {
  if (!title) return '';
  const withoutParens = stripParentheses(title.toLowerCase());
  return withoutParens
    .replace(/[0-9]+/g, '')
    .replace(/\b(micro[-\s]?tarefa|parte|modulo|módulo|tarefa|dia|semana)\b/gi, '')
    .replace(/[^a-z\u00c0-\u017f\s]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract action verb from title (first word)
 */
export function extractVerb(title?: string): string {
  if (!title) return 'unknown';
  const normalized = title.trim().toLowerCase();
  const first = normalized.split(/\s+/)[0];
  return first || 'unknown';
}
