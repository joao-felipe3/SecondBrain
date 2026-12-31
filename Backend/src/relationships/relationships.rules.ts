import { addDays } from '../routine/routine.util';
import type {
  NoteCategory,
  NoteDecryptedPayload,
  SafetyResource,
  SafetySupportNotice,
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

const SAFETY_KEYWORDS: readonly string[] = [
  'medo dele',
  'medo dela',
  'tenho medo',
  'com medo de voltar',
  'me ameacou',
  'me ameaça',
  'ameacou me',
  'ameaca de morte',
  'me bateu',
  'bate em mim',
  'me empurrou',
  'agressao fisica',
  'agrediu',
  'violencia domestica',
  'me trancou',
  'me impede de sair',
  'controla meu celular',
  'controla onde vou',
  'proibe de ver minha familia',
  'me xinga todo dia',
  'chantagem emocional grave',
  'coercao',
  'perseguicao',
];

export function normalizeLookupText(raw: string): string {
  return raw
    .slice(0, 2000)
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
  const matched = SAFETY_KEYWORDS.some((kw) => normalized.includes(kw));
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

/** Sugestão local de categoria para a caixa de entrada (Item 8 — sem IA). */
export function suggestNoteCategory(rawText: string): { category: NoteCategory; reason: string } {
  const normalized = normalizeLookupText(rawText);
  for (const rule of LOCAL_CATEGORY_RULES) {
    if (rule.keywords.some((kw) => normalized.includes(kw))) {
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
