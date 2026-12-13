export const MAX_SIGNAL_LENGTH = 140;

export type SignalSource = 'manual' | 'app' | 'os-guardian';
export type SignalClassification = 'productive' | 'neutral' | 'distracted';
export type ClassificationSource = 'privacy-rule' | 'ai' | 'heuristic' | 'user-corrected';
export type PrivacyMatchType = 'domain' | 'app' | 'keyword';

export interface SanitizedSignalResult {
  sanitizedText: string;
  extractedHost: string | null;
  redactions: string[];
}

export interface PrivacyRuleLike {
  pattern: string;
  matchType: PrivacyMatchType;
  recordSignal: boolean;
  allowAi: boolean;
  forcedLabel?: SignalClassification | null;
}

const PRODUCTIVE_KEYWORDS = [
  'vscode',
  'code',
  'ide',
  'código',
  'codigo',
  'estudo',
  'estudar',
  'aula',
  'leitura',
  'ler',
  'relatório',
  'relatorio',
  'documentação',
  'documentacao',
  'teste',
  'projeto',
  'revisão',
  'revisao',
  'escrita',
];

const DISTRACTED_KEYWORDS = [
  'instagram',
  'tiktok',
  'twitter',
  'x.com',
  'reddit',
  'netflix',
  'twitch',
  'jogo',
  'reels',
  'shorts',
  'feed',
  'youtube',
  'youtube.com',
];

/**
 * Remove URLs completas/query strings, e-mails, tokens/chaves, caminhos locais, CPFs/números longos
 * e limita a 140 caracteres antes de gravar no banco ou enviar à IA.
 */
export function sanitizeContextSignal(raw: unknown): SanitizedSignalResult {
  if (typeof raw !== 'string') {
    return { sanitizedText: '', extractedHost: null, redactions: [] };
  }

  const redactions = new Set<string>();
  let extractedHost: string | null = null;
  // eslint-disable-next-line no-control-regex
  let text = raw.replace(/[\u0000-\u001F\u007F]/g, ' ');

  text = text.replace(/https?:\/\/[^\s]+/gi, (match) => {
    redactions.add('url');
    try {
      const parsed = new URL(match);
      const host = parsed.hostname.replace(/^www\./i, '').toLowerCase();
      if (!extractedHost && host) extractedHost = host;
      return host ? `[url:${host}]` : '[url]';
    } catch {
      return '[url]';
    }
  });

  text = text.replace(/\?[A-Za-z0-9_.\-%=&]+/g, () => {
    redactions.add('url');
    return '';
  });

  text = text.replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, () => {
    redactions.add('email');
    return '[email]';
  });

  text = text.replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, () => {
    redactions.add('token');
    return '[token]';
  });
  text = text.replace(
    /\b(?:(?:sk|pk|ghp|gho|glpat|xox[baprs])[-_][A-Za-z0-9\-_]{8,}|AIza[A-Za-z0-9\-_]{16,})\b/g,
    () => {
      redactions.add('token');
      return '[token]';
    },
  );
  text = text.replace(/\beyJ[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\b/g, () => {
    redactions.add('token');
    return '[token]';
  });
  text = text.replace(/\b[A-Fa-f0-9]{24,}\b|\b[A-Za-z0-9+/]{32,}={0,2}\b/g, () => {
    redactions.add('token');
    return '[token]';
  });

  text = text.replace(
    /[A-Za-z]:[\\/](?:[^\r\n:*?"<>|]+[\\/])*[^\r\n:*?"<>|]*\.[A-Za-z0-9]{1,8}(?=$|\s|[,;.)"'])/g,
    () => {
      redactions.add('path');
      return '[path]';
    },
  );
  text = text.replace(/[A-Za-z]:[\\/][^\r\n"'<>|*?;]+/g, () => {
    redactions.add('path');
    return '[path]';
  });
  text = text.replace(
    /(^|\s)\/(?:Users|home|var|etc|tmp|mnt|opt)\/(?:[^\r\n/:*?"<>|]+\/)*[^\r\n/:*?"<>|]*\.[A-Za-z0-9]{1,8}(?=$|\s|[,;.)"'])/g,
    (_m, lead: string) => {
      redactions.add('path');
      return `${lead}[path]`;
    },
  );
  text = text.replace(
    /(^|\s)\/(?:Users|home|var|etc|tmp|mnt|opt)\/[^\r\n"'<>|*?;]+/g,
    (_m, lead: string) => {
      redactions.add('path');
      return `${lead}[path]`;
    },
  );

  text = text.replace(/\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, () => {
    redactions.add('number');
    return '[num]';
  });
  text = text.replace(
    /(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{2,3}\)[\s.-]?|\b\d{2,3}[\s.-])\d{4,5}[\s.-]\d{4}\b|\b(?!(?:19|20)\d{2}-(?:19|20)\d{2}\b)\d{4,5}-\d{4}\b/g,
    () => {
      redactions.add('number');
      return '[num]';
    },
  );
  text = text.replace(/\b\d{6,}\b/g, () => {
    redactions.add('number');
    return '[num]';
  });

  text = text.replace(/\s+/g, ' ').trim();
  if (text.length > MAX_SIGNAL_LENGTH) {
    text = text.slice(0, MAX_SIGNAL_LENGTH).trim();
    redactions.add('truncated');
  }

  return {
    sanitizedText: text,
    extractedHost,
    redactions: [...redactions],
  };
}

function ruleMatches<T extends PrivacyRuleLike>(
  input: { rawHint?: string | null; sanitizedText: string; extractedHost: string | null },
  rule: T,
): boolean {
  const pat = rule.pattern.trim().toLowerCase();
  if (!pat) return false;
  const host = (input.extractedHost ?? '').toLowerCase();
  const hint = (input.rawHint ?? '').toLowerCase();
  const body = input.sanitizedText.toLowerCase();

  if (rule.matchType === 'domain') {
    if (host === pat || host.endsWith(`.${pat}`)) return true;
    const domainToken = new RegExp(
      `(^|[^a-z0-9.-])${pat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9.-]|$)`,
    );
    return domainToken.test(hint) || domainToken.test(body);
  }

  return hint.includes(pat) || body.includes(pat) || host.includes(pat);
}

/**
 * Seleciona a regra de privacidade aplicável com precedência estrita:
 * 1) Denylist (`recordSignal === false`) sempre vence;
 * 2) Bloqueio de IA (`allowAi === false`) vence sobre permissão de IA;
 * 3) Padrão mais longo (mais específico).
 */
export function matchPrivacyRule<T extends PrivacyRuleLike>(
  input: { rawHint?: string | null; sanitizedText: string; extractedHost: string | null },
  rules: readonly T[],
): T | null {
  const matched = rules.filter((r) => ruleMatches(input, r));
  if (!matched.length) return null;

  matched.sort((a, b) => {
    if (a.recordSignal !== b.recordSignal) return a.recordSignal ? 1 : -1;
    if (a.allowAi !== b.allowAi) return a.allowAi ? 1 : -1;
    return b.pattern.trim().length - a.pattern.trim().length;
  });

  return matched[0] ?? null;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsKeyword(lowerText: string, keyword: string): boolean {
  const clean = keyword.trim().toLowerCase();
  const escaped = escapeRegExp(clean);
  if (!escaped) return false;
  const allowPlural = clean.length >= 4 && !/[\s.-]/.test(clean) && !clean.endsWith('s');
  const suffix = allowPlural ? 's?' : '';
  return new RegExp(`(?:^|[^\\p{L}\\p{N}_])${escaped}${suffix}(?:$|[^\\p{L}\\p{N}_])`, 'iu').test(
    lowerText,
  );
}

/** Classificação heurística determinística local (fallback sem custo de IA). */
export function classifySignalLocally(
  sanitizedText: string,
  categoryHint?: string | null,
): { classification: SignalClassification; confidence: number; rationale: string } {
  const lower = sanitizedText.toLowerCase();
  if (
    categoryHint === 'focus-complete' ||
    categoryHint === 'task-doing' ||
    PRODUCTIVE_KEYWORDS.some((kw) => containsKeyword(lower, kw))
  ) {
    return {
      classification: 'productive',
      confidence: 0.72,
      rationale: 'Atividade alinhada a execução ou estudo (heurística local).',
    };
  }

  if (categoryHint === 'idle' || DISTRACTED_KEYWORDS.some((kw) => containsKeyword(lower, kw))) {
    return {
      classification: 'distracted',
      confidence: 0.75,
      rationale: 'Contexto associado a entretenimento ou dispersão (heurística local).',
    };
  }

  return {
    classification: 'neutral',
    confidence: 0.55,
    rationale: 'Contexto registrado sem indicador forte de foco ou distração.',
  };
}
