export type ResearchKind = 'gift' | 'date' | 'itinerary';

export interface ForbiddenAiRefusal {
  blocked: true;
  category: 'judge_or_evaluate' | 'write_personal_message';
  reason: string;
  reflectionQuestions: string[];
}

export interface ResearchPreviewResult {
  blocked: boolean;
  refusal: ForbiddenAiRefusal | null;
  previewText: string;
  removedItems: string[];
  linkedNoteId: string | null;
  linkedNoteExcerpt: string;
}

export interface ResearchOptionItem {
  title: string;
  summary: string;
  url: string | null;
  consultedAt: string;
  linkedNoteReason: string;
  /** Sempre true (Item 38): opções da IA nunca viram gosto confirmado automaticamente. */
  isSuggestion: true;
  source: 'ai_grounded' | 'local_vault';
}

export interface ResearchExecutionResult {
  blocked: boolean;
  refusal: ForbiddenAiRefusal | null;
  aiUsed: boolean;
  consultedAt: string;
  approvedPreviewText: string;
  notice: string;
  options: ResearchOptionItem[];
}

const JUDGE_PATTERNS: readonly RegExp[] = [
  /quem\s+(tem|est[aá])\s+(com\s+a\s+)?raz[aã]o/i,
  /quem\s+est[aá]\s+(certo|errado|certa|errada)/i,
  /(julgue|julgar|analise|analisar)\s+(a\s+|nossa\s+|essa\s+)?briga/i,
  /(avalie|avaliar|nota\s+para)\s+(a\s+|o\s+|minha\s+|nossa\s+)?(rela[cç][aã]o|relacionamento|namoro|casamento)/i,
  /(ela|ele)\s+est[aá]\s+(errada|errado|sendo\s+injusta|manipulando)/i,
  /devo\s+terminar/i,
];

const WRITE_MESSAGE_PATTERNS: readonly RegExp[] = [
  /(escreva|redija|crie|elabore|fa[cç]a)\s+(uma\s+|um\s+)?(mensagem|carta|texto|pedido\s+de\s+desculpa|desculpas|declara[cç][aã]o|bilhete)/i,
  /o\s+que\s+(eu\s+)?(mando|envio|respondo|falo)\s+(no\s+whatsapp|pra\s+ela|para\s+ela|pra\s+ele|para\s+ele)/i,
  /responda\s+(por\s+mim|para\s+ela|pra\s+ela)/i,
  /mensagem\s+de\s+(desculpa|anivers[aá]rio|amor|bom\s+dia)/i,
];

const SENSITIVE_STRIP_PATTERNS: readonly { label: string; regex: RegExp }[] = [
  { label: 'e-mail', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { label: 'telefone', regex: /\b(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?\d{4,5}[\s-]?\d{4}\b/g },
  { label: '@usuário', regex: /@[a-z0-9._-]+/gi },
  {
    label: 'saúde/diagnóstico',
    regex:
      /\b(depress[aã]o|ansiedade|rem[eé]dio|medicamento|terapia|psic[oó]logo|psiquiatra|diagn[oó]stico|cirurgia|doen[cç]a)\b/gi,
  },
  {
    label: 'briga/conflito',
    regex: /\b(briga|brigamos|discuss[aã]o|discutimos|ci[uú]mes|trai[cç][aã]o)\b/gi,
  },
];

/**
 * Filtro determinístico sem IA (Item 39):
 * Nunca julga brigas, nunca avalia a relação e nunca escreve mensagens/cartas/desculpas.
 */
export function detectForbiddenAiIntent(text: string): ForbiddenAiRefusal | null {
  const clean = text.trim();
  if (!clean) return null;

  if (JUDGE_PATTERNS.some((re) => re.test(clean))) {
    return {
      blocked: true,
      category: 'judge_or_evaluate',
      reason:
        'A IA não julga brigas, não diz quem tem razão nem avalia o relacionamento. Quem vive a história são vocês dois.',
      reflectionQuestions: [
        'O que cada um de vocês estava tentando proteger ou cuidar naquele momento?',
        'Como alguém que quer o bem dos dois contaria essa situação sem apontar culpados?',
        'Que pergunta sincera você gostaria de fazer a ela depois que os dois estiverem calmos?',
      ],
    };
  }

  if (WRITE_MESSAGE_PATTERNS.some((re) => re.test(clean))) {
    return {
      blocked: true,
      category: 'write_personal_message',
      reason:
        'A IA não redige mensagens, cartas nem pedidos de desculpas no seu lugar — o cuidado perde valor quando não vem das suas palavras.',
      reflectionQuestions: [
        'Qual fato concreto ou gesto dela você quer reconhecer com sinceridade?',
        'O que você sente de verdade agora, em uma frase simples e sua?',
        'O que você quer combinar ou perguntar daqui para frente?',
      ],
    };
  }

  return null;
}

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const EDGE_PUNCTUATION = new Set([',', ';', '.', '-', ' ', '\t', '\r', '\n']);

function trimEdgePunctuation(text: string): string {
  let start = 0;
  let end = text.length;
  while (start < end && EDGE_PUNCTUATION.has(text[start])) start += 1;
  while (end > start && EDGE_PUNCTUATION.has(text[end - 1])) end -= 1;
  return text.slice(start, end);
}

/**
 * Sanitiza um texto de critério removendo nomes/apelidos da pessoa, contatos e termos sensíveis (Item 37).
 */
export function sanitizeResearchCriteriaText(
  raw: string,
  forbiddenNames: readonly string[],
): { cleaned: string; removedItems: string[] } {
  let out = raw.trim();
  const removed = new Set<string>();

  for (const item of SENSITIVE_STRIP_PATTERNS) {
    if (item.regex.test(out)) {
      removed.add(item.label);
      out = out.replace(item.regex, '').trim();
    }
  }

  for (const name of forbiddenNames) {
    const trimmed = name.trim();
    if (trimmed.length < 2) continue;
    const re = new RegExp(`\\b${escapeRegExp(trimmed)}\\b`, 'gi');
    if (re.test(out)) {
      removed.add('nome/apelido');
      out = out.replace(re, '').trim();
    }
  }

  const normalized = out.split(/\s+/).filter(Boolean).join(' ');
  const cleaned = trimEdgePunctuation(normalized).slice(0, 320);
  return { cleaned, removedItems: [...removed] };
}

/** Monta a prévia mínima editável antes de qualquer chamada à IA (Item 37). */
export function buildMinimalResearchPreview(input: {
  kind: ResearchKind;
  queryText?: string;
  linkedNoteText?: string;
  maxBudgetBrl?: number | null;
  whenHint?: string;
  cityHint?: string;
  forbiddenNames: readonly string[];
}): { previewText: string; removedItems: string[] } {
  const parts: string[] = [];
  const removed = new Set<string>();

  const collect = (raw?: string) => {
    if (!raw?.trim()) return;
    const { cleaned, removedItems } = sanitizeResearchCriteriaText(raw, input.forbiddenNames);
    for (const r of removedItems) removed.add(r);
    if (cleaned) parts.push(cleaned);
  };

  collect(input.linkedNoteText);
  collect(input.queryText);
  if (
    typeof input.maxBudgetBrl === 'number' &&
    Number.isFinite(input.maxBudgetBrl) &&
    input.maxBudgetBrl > 0
  ) {
    parts.push(`até R$ ${Math.round(input.maxBudgetBrl)}`);
  }
  collect(input.whenHint);
  collect(input.cityHint);

  return {
    previewText: parts.join(', ').slice(0, 320),
    removedItems: [...removed],
  };
}

/** Normaliza URL retornada pelo grounding (apenas http/https válidos). */
export function normalizeResearchUrl(raw?: string | null): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Extrai opções curtas do texto/fontes grounded da IA (sempre marcadas como sugestão). */
export function buildGroundedResearchOptions(
  aiText: string,
  sources: ReadonlyArray<{ title: string; url: string }>,
  consultedAt: string,
  linkedNoteReason: string,
): ResearchOptionItem[] {
  const cleanSummary = aiText.trim().slice(0, 360);
  const validSources = sources
    .map((s) => ({ title: s.title.trim(), url: normalizeResearchUrl(s.url) }))
    .filter((s): s is { title: string; url: string } => Boolean(s.url))
    .slice(0, 4);

  if (validSources.length > 0) {
    return validSources.map((src, idx) => ({
      title: src.title || `Opção ${idx + 1}`,
      summary: idx === 0 && cleanSummary ? cleanSummary : 'Opção encontrada na pesquisa web.',
      url: src.url,
      consultedAt,
      linkedNoteReason,
      isSuggestion: true,
      source: 'ai_grounded',
    }));
  }

  if (!cleanSummary) return [];
  return [
    {
      title: 'Resumo de sugestões encontradas',
      summary: cleanSummary,
      url: null,
      consultedAt,
      linkedNoteReason,
      isSuggestion: true,
      source: 'ai_grounded',
    },
  ];
}
