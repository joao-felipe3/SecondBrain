import {
  DOPAMINE_CATEGORY_IDS,
  DOPAMINE_CATEGORY_LABELS,
  type DopamineCategoryConfig,
  type DopamineCategoryId,
} from './dopamine-sources.util';
import type { IfThenAction, IfThenTrigger } from '../schemas/if-then-rule.schema';
import { isDopamineTrigger } from './intervention-types';

// Lê uma regra escrita com as próprias palavras ("se eu abrir o Instagram, então ler 1 página"), sem IA.

const CATEGORY_WORDS: Record<DopamineCategoryId, RegExp> = {
  social: /\b(redes? socia(l|is)|instagram|insta|facebook|twitter|reddit|threads)\b/,
  'short-video': /\b(videos? curtos?|tiktok|kwai|reels|shorts)\b/,
  games: /\b(jogos?|jogar|games?|steam|twitch|valorant|lol)\b/,
  news: /\b(noticias?|jornal|portal)\b/,
  shopping: /\b(compras?|comprar|shopee|mercado livre|aliexpress|amazon)\b/,
};

const plain = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** O nome do site sem o final: `instagram.com` → `instagram`. */
const sourceName = (pattern: string): string => plain(pattern).split('.')[0];

function categoryIn(
  text: string,
  categories: readonly DopamineCategoryConfig[],
): DopamineCategoryId | null {
  const words = new Set(text.split(/[^a-z0-9]+/));
  // nome curto demais casaria com qualquer palavra
  const own = categories.find((c) =>
    c.sources.some((s) => sourceName(s.pattern).length >= 4 && words.has(sourceName(s.pattern))),
  );
  return own?.id ?? DOPAMINE_CATEGORY_IDS.find((id) => CATEGORY_WORDS[id].test(text)) ?? null;
}

function timeIn(text: string): string | null {
  const match = /\b([01]?\d|2[0-3])(?::([0-5]\d)|h([0-5]\d)?)\b/.exec(text);
  return match ? `${match[1].padStart(2, '0')}:${match[2] ?? match[3] ?? '00'}` : null;
}

function triggerIn(
  condition: string,
  categories: readonly DopamineCategoryConfig[],
): IfThenTrigger | null {
  const category = categoryIn(condition, categories);
  if (/\b(cota|limite)\b/.test(condition)) {
    const percent = Number(/(\d{2,3}) ?%/.exec(condition)?.[1] ?? 80);
    return {
      type: 'dopamine-quota',
      quotaPercent: Math.min(100, Math.max(10, percent)),
      ...(category ? { category } : {}),
    };
  }
  if (/\badi(ar|ei|o|ada|ado|amentos?)\b/.test(condition)) {
    const times = Number(/\b(\d{1,4}) ?(vezes|x)\b/.exec(condition)?.[1] ?? 2);
    return { type: 'task-postponed', minPostpones: Math.min(20, Math.max(1, times)) };
  }
  if (/\binterromp|\binterrup/.test(condition)) return { type: 'focus-interrupted' };
  if (category) return { type: 'dopamine-source', category };
  if (/\bdistra|\bdispers/.test(condition)) return { type: 'distraction-streak', minStreak: 2 };
  if (/\b(energia baixa|sem energia|cansad[oa]|desanimad[oa]|check-?in baixo)\b/.test(condition)) {
    return { type: 'low-checkin', maxRating: 2 };
  }
  const hhmm = timeIn(condition);
  return hhmm ? { type: 'time-of-day', hhmm } : null;
}

function actionTypeIn(action: string, trigger: IfThenTrigger): IfThenAction['type'] {
  const dopamine = isDopamineTrigger(trigger.type);
  if (dopamine && /\bbloque/.test(action)) return 'soft-block';
  if (/\bcheck-?in\b/.test(action)) return 'quick-checkin';
  if (/\b(decomp|dividir|quebrar)/.test(action)) return 'suggest-decompose';
  if (/\b(retomar|voltar)\b/.test(action)) return 'resume-mission';
  if (/\b\d{1,4} ?min/.test(action)) return 'suggest-5min-sprint';
  // "então ler 1 página": a própria frase é a intenção a mostrar
  return dopamine ? 'show-intention' : 'custom-message';
}

export interface RuleDraft {
  name: string;
  trigger: IfThenTrigger;
  action: IfThenAction;
  /** O que a pessoa escreveu e a regra não consegue guardar. */
  warnings: string[];
}

/** Tira pontos e exclamações do fim. Sem regex: `[.!]+$` fica lenta com muitos repetidos no meio. */
function withoutEnding(text: string): string {
  let end = text.length;
  while (end > 0 && '.!'.includes(text[end - 1])) end--;
  return text.slice(0, end);
}

const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

export function draftWarnings(condition: string, trigger: IfThenTrigger): string[] {
  const warnings: string[] = [];
  if (trigger.type !== 'time-of-day' && timeIn(plain(condition))) {
    warnings.push('A regra não guarda o horário junto com esse gatilho: ela vai valer o dia todo.');
  }
  if (trigger.type === 'dopamine-source' && trigger.category) {
    warnings.push(`Vale para toda a categoria ${DOPAMINE_CATEGORY_LABELS[trigger.category]}.`);
  }
  return warnings;
}

/** `null` quando falta o gatilho ou a ação: aí vale perguntar à IA. */
export function parseRuleText(
  raw: string,
  categories: readonly DopamineCategoryConfig[],
): RuleDraft | null {
  const text = withoutEnding(raw.replace(/\s+/g, ' ').trim());
  const split = /,? ent[aã]o |, ?/i.exec(text);
  if (!split) return null;
  const condition = text.slice(0, split.index).replace(/^(se|quando|sempre que) /i, '');
  const actionText = text.slice(split.index + split[0].length).trim();
  if (!condition || !actionText) return null;
  const trigger = triggerIn(plain(condition), categories);
  if (!trigger) return null;

  const type = actionTypeIn(plain(actionText), trigger);
  const minutes = Number(/\b(\d{1,4}) ?min/.exec(plain(actionText))?.[1] ?? 5);
  return {
    name: capitalize(`se ${condition}`).slice(0, 100),
    trigger,
    action: {
      type,
      message: capitalize(actionText).slice(0, 220),
      ...(type === 'suggest-5min-sprint' ? { sprintMinutes: Math.min(30, Math.max(1, minutes)) } : {}),
    },
    warnings: draftWarnings(condition, trigger),
  };
}
