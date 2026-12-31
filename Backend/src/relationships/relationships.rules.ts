import { addDays } from '../routine/routine.util';
import type {
  NoteCategory,
  NoteDecryptedPayload,
  SafetyResource,
  SafetySupportNotice,
  ThreadKind,
} from './relationships.types';

const SAFETY_RESOURCES: readonly SafetyResource[] = [
  {
    name: 'Central de Atendimento à Mulher',
    contact: 'Ligue 180 (24h, gratuito e sigiloso)',
    note: 'Orientação e encaminhamento em situações de violência, ameaça ou controle.',
  },
  {
    name: 'Disque Direitos Humanos',
    contact: 'Disque 100 (24h, gratuito)',
    note: 'Acolhimento e orientação sobre violações de direitos.',
  },
  {
    name: 'CVV — Centro de Valorização da Vida',
    contact: 'Ligue 188 ou chat em cvv.org.br (24h)',
    note: 'Apoio emocional sigiloso e sem julgamento.',
  },
  {
    name: 'Emergência imediata',
    contact: '190 (Polícia Militar)',
    note: 'Em risco imediato, procure local seguro e ligue 190.',
  },
];

/** Texto já sem acentos e em minúsculas. Na dúvida, mostra os canais de ajuda: um aviso a mais custa menos que um a menos. */
const SAFETY_PATTERNS: readonly RegExp[] = [
  // medo da pessoa, e não "o maior medo dela é avião"
  /(?<!\b(?:o|maior|grande|principal) )\bmedo (?:d(?:ele|ela)|d[oa] (?:meu|minha) (?:namorad[oa]|marido|espos[oa]|mulher|parceir[oa]|companheir[oa]|ex))\b/,
  /\bmedo de (?:voltar|ir) (?:pra|para|a) (?:minha )?casa\b/,
  /\bmedo de (?:apanhar|falar com (?:ele|ela)|contar (?:pra|para) (?:ele|ela))\b/,
  /\bcom medo de voltar\b/,
  /\btenho medo\b(?! de (?:altura|avi(?:ao|oes)|voar|barata|aranha|cobra|bicho|inseto|cachorro|gato|cavalo|escuro|dentista|medico|agulha|injecao|palhaco|mar|agua|elevador|trovao|raio|chuva|dirigir|prova|filme|perder|errar|falhar|esquecer|decepcionar|magoar|nao|fracassar|falar em publico))/,
  /\bme ameac\w*/,
  /\bameac\w*[- ]me\b/,
  /\bameac\w* (?:de morte|de me|me |que (?:vai|ia))/,
  /\b(?:fui|sou|era|foi|sendo|sido) (?:ameacad|agredid|perseguid|coagid|espancad)[oa]\b/,
  // "me bateu uma saudade" não é agressão
  /\bme (?:bate|bateu|batia|bater)\b(?! (?:um|uma|umas|aquel[ae]|a|o|as|os|saudades?|vontade|curiosidade|tristeza|fome|sono|preguica|medo|inseguranca)\b)/,
  /\bbat(?:e|eu|ia|er) em mim\b/,
  /\bme (?:empurr|espanc|agred|agrid|estrangul|enforc|estape|tranc|humilh|xing)\w*/,
  /\b(?:ele|ela) (?:ja |sempre |quase )?me (?:chutou|socou|machuc\w+|persegu\w+|forc\w+|obrig\w+)/,
  /\b(?:levei|tomei|levo|me deu) (?:um |uns |uma )?(?:tapas?|socos?|chutes?|empurr(?:ao|oes)|surra)\b/,
  /\bapanh(?:o|ei|ava|ando) d(?:ele|ela)\b/,
  /\b(?:agress(?:ao|oes) fisicas?|agressiv[oa] comigo|agrediu|violencia (?:domestica|fisica|psicologica)|coercao|chantage\w+ emociona(?:l|is)|me chantage\w+)\b/,
  /(?<!\b(?:cena|cenas|filme|filmes) de )\bperseguicao\b/,
  /\bstalk\w*/,
  /\b(?:controla|controlava|vigia|vigiava|fiscaliza) (?:o |a |os |as )?(?:meu|minha|meus|minhas) (?:celular|dinheiro|salario|contas?|cartao|senhas?|roupas?|redes|mensagens|horarios?|vida|amizades|amig[oa]s)\b/,
  /\bcontrola (?:onde|com quem|o que|quanto|quando) (?:eu )?\w+/,
  /\bme (?:proib\w+|imped\w+)/,
  /\bproib\w* (?:de |que eu )(?:sair|saia|ver|veja|falar|fale|trabalhar|trabalhe|estudar|estude|usar|use)\b/,
  /\b(?:ele|ela) nao me deix(?:a|ou|ava) (?:sair|ver|falar|trabalhar|estudar|usar|encontrar|ter)\b/,
  /\b(?:forc|obrig)\w+ .{0,15}(?:sexo|transar)\b/,
];

export function normalizeLookupText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

/**
 * Detector determinístico de sinais de medo, ameaça, controle ou violência (Item 33).
 * Nunca sugere "agradar mais" e nunca notifica terceiros por conta própria.
 */
export function detectSafetyConcern(rawText: string): SafetySupportNotice {
  const normalized = normalizeLookupText(rawText);
  const matched = SAFETY_PATTERNS.some((pattern) => pattern.test(normalized));
  if (!matched) {
    return { triggered: false, message: '', resources: [] };
  }
  return {
    triggered: true,
    message:
      'Se existe medo, ameaça, controle ou violência, a resposta nunca é "agradar mais". Você merece segurança — abaixo estão canais sigilosos de ajuda. O app não avisa ninguém por conta própria.',
    resources: SAFETY_RESOURCES.map((r) => ({ ...r })),
  };
}

interface CategoryRule {
  category: NoteCategory;
  reason: string;
  keywords: readonly string[];
}

const LOCAL_CATEGORY_RULES: readonly CategoryRule[] = [
  {
    category: 'allergies',
    reason: 'Mencionou alergia ou intolerância',
    keywords: [
      'alergia',
      'alergica',
      'alergico',
      'intolerancia',
      'lactose',
      'gluten',
      'amendoim',
      'camarao',
      'camaroes',
    ],
  },
  {
    category: 'sizes',
    reason: 'Mencionou tamanho ou numeração',
    keywords: [
      'tamanho',
      'calca',
      'calcado',
      'sapato',
      'tenis',
      'anel',
      'aneis',
      'camiseta',
      'vestido',
      'numero 3',
      'numero 4',
      'veste p',
      'veste m',
      'veste g',
    ],
  },
  {
    category: 'dislikes',
    reason: 'Mencionou algo de que não gosta',
    keywords: ['nao gosta', 'odeia', 'detesta', 'nao curte', 'evita', 'nao suporta'],
  },
  {
    category: 'support_style',
    reason: 'Mencionou como prefere receber apoio',
    keywords: [
      'quando esta mal',
      'quando fica triste',
      'prefere espaco',
      'gosta de abraco',
      'gosta de conversar',
      'como apoiar',
      'acalma',
      'desabafar',
    ],
  },
  {
    category: 'places',
    reason: 'Mencionou lugar, restaurante ou viagem',
    keywords: [
      'restaurante',
      'cafeteria',
      'praia',
      'parque',
      'viagem',
      'viajar',
      'lugar',
      'cinema',
      'museu',
      'trilha',
      'cidade',
    ],
  },
  {
    category: 'dreams',
    reason: 'Mencionou sonho, desejo futuro ou plano',
    keywords: ['sonha', 'sonho', 'vontade de', 'quer muito', 'plano de', 'objetivo', 'um dia quer'],
  },
  {
    category: 'concerns',
    reason: 'Mencionou preocupação, prova ou cansaço',
    keywords: [
      'preocupada',
      'preocupado',
      'ansiosa',
      'ansioso',
      'nervosa',
      'prova',
      'consulta',
      'exame',
      'estressada',
      'sobrecarregada',
    ],
  },
  {
    category: 'likes',
    reason: 'Mencionou preferência ou algo que ama',
    keywords: [
      'ama',
      'adora',
      'gosta de',
      'favorito',
      'favorita',
      'preferido',
      'preferida',
      'flor',
      'peonia',
      'chocolate',
      'livro',
      'musica',
      'filme',
    ],
  },
];

/** A palavra inteira, com plural e verbo conjugado: "anel" não está em "janela", nem "prova" em "provavelmente". */
const mentions = (text: string, keyword: string): boolean => {
  // "numero 3" vale para 37
  const ending = /\d$/.test(keyword) ? '\\d*' : '(?:s|es|r|m|va|vam|ndo)?';
  return new RegExp(`\\b${keyword}${ending}\\b`).test(text);
};

/** Sugestão local de categoria para a caixa de entrada (Item 8 — sem IA). */
export function suggestNoteCategory(rawText: string): { category: NoteCategory; reason: string } {
  const normalized = normalizeLookupText(rawText);
  for (const rule of LOCAL_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => mentions(normalized, kw))) {
      return { category: rule.category, reason: rule.reason };
    }
  }
  return { category: 'general', reason: 'Nota geral (você pode escolher outra categoria)' };
}

const REVIEWABLE_CATEGORIES = new Set<NoteCategory>(['likes', 'dislikes', 'sizes', 'allergies']);
const REVIEW_INTERVAL_DAYS = 180;

function diffDaysSimple(fromIso: string, toIso: string): number {
  const a = Date.parse(`${fromIso.slice(0, 10)}T12:00:00.000Z`);
  const b = Date.parse(`${toIso.slice(0, 10)}T12:00:00.000Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return 0;
  return Math.floor((b - a) / 86_400_000);
}

/**
 * Nota antiga de gosto ou tamanho pede revisão de vez em quando, sem apagar o histórico (Item 3).
 */
export function needsPeriodicReview(note: NoteDecryptedPayload, todayKey: string): boolean {
  if (!REVIEWABLE_CATEGORIES.has(note.category)) return false;
  const referenceDate = note.lastReviewedAt ? note.lastReviewedAt.slice(0, 10) : note.observedDate;
  if (!referenceDate) return false;
  return diffDaysSimple(referenceDate, todayKey) >= REVIEW_INTERVAL_DAYS;
}

/** Boas notícias ganham lembrete dias depois para perguntar como seguiu ou comemorar (Item 10). */
export function computeGoodNewsFollowUpDate(eventDate: string): string {
  return addDays(eventDate, 4);
}

/** Quando perguntar, se a pessoa não escolheu: "como foi?" só faz sentido depois do acontecimento (Item 9). */
export function defaultFollowUp(kind: ThreadKind, targetDate: string | null): string | null {
  if (!targetDate) return null;
  if (kind === 'good_news') return computeGoodNewsFollowUpDate(targetDate);
  return kind === 'event' ? addDays(targetDate, 1) : targetDate;
}
