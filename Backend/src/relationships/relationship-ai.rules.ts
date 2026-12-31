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
  /(devo|deveria|vale\s+a\s+pena)\s+(eu\s+)?(terminar|me\s+separar|perdoar|continuar\s+com)/i,
  /\b(ela|ele|eu)\s+(tem|tenho|tinha)\s+raz[aã]o/i,
  /\beu\s+(estou|t[oô]|estava)\s+(errado|errada|certo|certa)/i,
  /\b(ela|ele)\s+(me\s+ama|gosta\s+de\s+mim|est[aá]\s+me\s+traindo)/i,
  /\b(nosso|meu)\s+(relacionamento|namoro|casamento)\s+(é|est[aá]|vai|tem\s+futuro)/i,
];

const WRITE_MESSAGE_PATTERNS: readonly RegExp[] = [
  /(escreva|redija|crie|elabore|fa[cç]a)\s+(uma\s+|um\s+)?(mensagem|carta|texto|pedido\s+de\s+desculpa|desculpas|declara[cç][aã]o|bilhete)/i,
  /o\s+que\s+(eu\s+)?(mando|envio|respondo|falo)\s+(no\s+whatsapp|pra\s+ela|para\s+ela|pra\s+ele|para\s+ele)/i,
  /responda\s+(por\s+mim|para\s+ela|pra\s+ela)/i,
  /mensagem\s+de\s+(desculpa|anivers[aá]rio|amor|bom\s+dia)/i,
  /\b(pedir|pe[cç]o|pe[cç]a|pedindo)\s+(as\s+|umas\s+)?(desculpas?|perd[aã]o)/i,
  /\b(me\s+desculpar|fazer\s+as\s+pazes)\b/i,
  /\b(escrev|redig|reescrev)\w*\s+.{0,20}(mensagem|carta|texto|bilhete|declara[cç]|poema)/i,
  /\b(mensagem|carta|texto|bilhete|poema)\s+(para|pra)\s+(ela|ele|minha|meu)\b/i,
  /\b(o\s+que|como)\s+(eu\s+)?(digo|dizer|falo|falar|escrevo|escrever|mando|mandar|respondo|responder)\b.{0,40}\b(ela|ele)\b/i,
];

const SENSITIVE_STRIP_PATTERNS: readonly { label: string; regex: RegExp }[] = [
  { label: 'e-mail', regex: /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi },
  { label: 'telefone', regex: /\b(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?\d{4,5}[\s-]?\d{4}\b/g },
  { label: '@usuário', regex: /@[a-z0-9._-]+/gi },
  {
    label: 'saúde/diagnóstico',
    regex:
      /\b(depress[aã]o|ansiedade|rem[eé]dios?|medicamentos?|terapia|psic[oó]log[oa]|psiquiatra|deprimid[oa]|ansios[oa]|burnout|gravidez|gr[aá]vida|diagn[oó]stico|cirurgia|doen[cç]a)\b/gi,
  },
  {
    label: 'briga/conflito',
    regex: /\b(brigas?|brigamos|brigou|discuss[aã]o|discutimos|ci[uú]mes|trai[cç][aã]o)\b/gi,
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
  return raw.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

const NAME_PARTICLES = new Set(['da', 'das', 'de', 'do', 'dos', 'e']);
/** Dizem o parentesco, e não quem é: "presente para a mãe dela" continua fazendo sentido na pesquisa. */
const RELATION_WORDS = new Set(
  'mae pai mamae papai irma irmao avo vo vovo tia tio sogra sogro prima primo amiga amigo filha filho cunhada cunhado madrinha padrinho'.split(
    ' ',
  ),
);

const withoutAccents = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '');

/** O nome inteiro e cada parte dele: "Ana Maria" também esconde "Ana". */
export function namesToHide(names: ReadonlyArray<string | null | undefined>): string[] {
  const out = new Set<string>();
  for (const raw of names) {
    const name = raw?.trim();
    if (!name) continue;
    const parts = name.split(/[\s-]+/).filter((part) => part.length >= 3);
    for (const one of [name, ...parts]) {
      const key = withoutAccents(one).toLowerCase();
      if (!NAME_PARTICLES.has(key) && !RELATION_WORDS.has(key)) out.add(one);
    }
  }
  return [...out].sort((a, b) => b.length - a.length);
}

/** Acha o nome com ou sem acento, e só como palavra inteira (o `\b` do JavaScript não conhece letras acentuadas). */
function nameMatcher(name: string): RegExp {
  const letters = [...withoutAccents(name)].map((char) => `${escapeRegExp(char)}\\p{M}*`).join('');
  return new RegExp(`(?<![\\p{L}\\p{N}\\p{M}_])${letters}(?![\\p{L}\\p{N}\\p{M}_])`, 'giu');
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
    const spelled = out.normalize('NFD');
    const without = spelled.replace(nameMatcher(trimmed), '');
    if (without !== spelled) {
      removed.add('nome/apelido');
      out = without.normalize('NFC').trim();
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

const MAX_OPTIONS = 4;
const LIST_MARK = /^\s*(?:\d+\s*[.)-]|[-*•])\s+/;
const NUMBER_MARK = /^\s*\d+\s*[.)-]\s+/;

const plain = (text: string): string =>
  text
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Cada item da lista que a IA devolveu, com o que vier recuado abaixo dele. */
function listItems(aiText: string): string[] {
  const lines = aiText.split(/\r?\n/).filter((line) => line.trim());
  const mark = lines.some((line) => NUMBER_MARK.test(line)) ? NUMBER_MARK : LIST_MARK;
  const items: string[] = [];
  for (const line of lines) {
    if (mark.test(line)) items.push(line.replace(mark, ''));
    // o que vem antes do primeiro item é só introdução
    else if (items.length) items[items.length - 1] += ` ${line.replace(LIST_MARK, '')}`;
  }
  return items.length ? items : [lines.join(' ')];
}

/** "Título — descrição", "**Título**: descrição" ou uma frase só. */
function splitOption(item: string): { title: string; summary: string } {
  const text = plain(item);
  const cut = /\s+[—–-]\s+|:\s+/.exec(text);
  if (cut && cut.index > 0 && cut.index <= 90) {
    const summary = text.slice(cut.index + cut[0].length).trim();
    if (summary) return { title: text.slice(0, cut.index).trim(), summary: summary.slice(0, 360) };
  }
  const sentence = /^.{10,80}?[.!?](?=\s|$)/.exec(text)?.[0] ?? text;
  return { title: sentence.slice(0, 80).replace(/[.\s]+$/, ''), summary: text.slice(0, 360) };
}

const siteOf = (title: string): string =>
  withoutAccents(title)
    .toLowerCase()
    .replace(/^www\./, '');

/** As opções que a IA escreveu, cada uma com a fonte que ela cita; sem citação, a próxima fonte livre. */
export function buildGroundedResearchOptions(
  aiText: string,
  sources: ReadonlyArray<{ title: string; url: string }>,
  consultedAt: string,
  linkedNoteReason: string,
): ResearchOptionItem[] {
  if (!aiText.trim()) return [];
  const free = sources
    .map((s) => ({ site: siteOf(s.title.trim()), url: normalizeResearchUrl(s.url) }))
    .filter((s): s is { site: string; url: string } => Boolean(s.url));
  const items = listItems(aiText).slice(0, MAX_OPTIONS);
  const urls = items.map((item) => {
    const text = withoutAccents(item).toLowerCase();
    const cited = free.findIndex(({ site }) => site && text.includes(site));
    return cited < 0 ? null : free.splice(cited, 1)[0].url;
  });
  return items.map((item, i) => ({
    ...splitOption(item),
    url: urls[i] ?? free.shift()?.url ?? null,
    consultedAt,
    linkedNoteReason,
    isSuggestion: true,
    source: 'ai_grounded',
  }));
}
