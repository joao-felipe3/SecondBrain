import type { SanitizeLimits } from '../registry/prompt-definition';

/**
 * Saneamento da saída da IA antes do esquema (Fase 7, Onda D, item 10). A resposta é dado não confiável que vai para
 * o banco e para a tela: tira marcação HTML, caracteres de controle e chaves perigosas, e corta textos e listas
 * grandes demais. Os enums fechados e as faixas numéricas ficam no esquema de cada prompt.
 */
export const DEFAULT_SANITIZE_LIMITS: SanitizeLimits = {
  maxStringLength: 8000,
  maxArrayItems: 200,
  maxDepth: 8,
};

/** Blocos que somem com o conteúdo: o texto de dentro não é para ninguém ler. */
const DANGEROUS_BLOCKS =
  /<(script|style|iframe|object|embed|noscript|template)\b[^>]*>[\s\S]*?<\/\1\b[^>]*>/gi;

/**
 * Sem par, estas saem em qualquer caixa (o navegador lê `<SCRIPT>` como `<script>`), e mesmo sem o `>`: o que vem
 * depois na tela poderia fechar a etiqueta.
 */
const LONE_ACTIVE_TAG = /<\/?(?:script|iframe)\b(?:[^<>]*>)?/gi;

/**
 * Etiquetas de HTML conhecidas, em minúsculas. Só elas saem: um texto como "criar o componente <Header>" ou
 * "a < b > c" continua igual.
 */
const HTML_TAG =
  /<\/?(?:a|abbr|b|blockquote|body|br|button|code|div|em|embed|font|form|h[1-6]|head|hr|html|i|img|input|label|li|link|meta|noscript|object|ol|p|pre|s|section|select|small|span|strong|style|sub|sup|svg|table|tbody|td|template|textarea|th|thead|tr|u|ul)\b[^<>]*>/g;

/** Controle invisível, menos quebra de linha e tabulação. */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** Tira o padrão até não sobrar nenhum: tirar um pedaço pode juntar os dois lados de outro (`<scr<b>ipt>`). */
function removeAll(text: string, pattern: RegExp): string {
  let clean = text;
  let before: string;
  do {
    before = clean;
    clean = clean.replace(pattern, '');
  } while (clean !== before);
  return clean;
}

export function sanitizeAiText(
  text: string,
  maxLength = DEFAULT_SANITIZE_LIMITS.maxStringLength,
): string {
  // os invisíveis saem primeiro: no meio de uma etiqueta, eles a escondiam das regras seguintes
  let clean = text.replace(CONTROL_CHARS, '');
  let before: string;
  // o que um padrão tira também pode formar o de outro
  do {
    before = clean;
    for (const pattern of [DANGEROUS_BLOCKS, LONE_ACTIVE_TAG, HTML_TAG]) {
      clean = removeAll(clean, pattern);
    }
  } while (clean !== before);
  return clean.length > maxLength ? clean.slice(0, maxLength) : clean;
}

/** Aplica o saneamento em todo texto da saída, em qualquer profundidade (até o limite). */
export function sanitizeAiValue(value: unknown, limits: Partial<SanitizeLimits> = {}): unknown {
  const l = { ...DEFAULT_SANITIZE_LIMITS, ...limits };

  const walk = (node: unknown, depth: number): unknown => {
    if (typeof node === 'string') return sanitizeAiText(node, l.maxStringLength);
    if (node === null || typeof node !== 'object') return node;
    // fundo demais: corta aqui (o esquema decide se a falta do ramo invalida a saída)
    if (depth >= l.maxDepth) return Array.isArray(node) ? [] : {};
    if (Array.isArray(node)) return node.slice(0, l.maxArrayItems).map((item) => walk(item, depth + 1));
    const out: Record<string, unknown> = {};
    for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(key)) continue;
      out[key] = walk(child, depth + 1);
    }
    return out;
  };

  return walk(value, 0);
}
