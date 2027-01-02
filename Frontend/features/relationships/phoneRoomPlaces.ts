// O que cada lugar do Quarto mostra primeiro no celular: a coisa da vez, as listas e as linhas de texto.
import { shiftDateKey } from '~/features/home/kitchen.types';
import { DAY_NAMES, hourText } from '~/features/training/phoneTraining';
import type { CareItemView, GiftStatus, GiftView, ImportantDateView } from './care-gifts.types';
import type { DateIdeaView, ProtectedBlockView } from './dates-time.types';
import type { ReflectionKind, ReflectionView } from './journal.types';
import { nearDay, nextReminder, shortDate } from './phoneRoom';
import {
  NOTE_CATEGORY_LABELS,
  type NoteCategory,
  type NoteOrigin,
  type RelationshipNoteItem,
  type RelationshipThreadItem,
  type ThreadKind,
} from './relationships.types';

export interface Choice<T extends string = string> {
  id: T;
  label: string;
}

export const upperFirst = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
const weekday = (date: string) => (new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7;
export const dayName = (date: string) => DAY_NAMES[weekday(date)]!.toLowerCase();

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
export const monthName = (date: string) => MONTHS[Number(date.slice(5, 7)) - 1] ?? '';

/** 2h, 1h30, 45 min */
export function spanText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return `${Math.floor(minutes / 60)}h${rest ? String(rest).padStart(2, '0') : ''}`;
}

export const moneyText = (value: number) =>
  `R$ ${value.toLocaleString('pt-BR', { minimumFractionDigits: value % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;

/** O valor digitado: nulo sem nada escrito e `undefined` quando não é um valor que o servidor aceita. */
export function moneyOf(text: string): number | null | undefined {
  const clean = text.replace(/R\$|\s/g, '');
  if (!clean) return null;
  if (!/^\d+([.,]\d{1,2})?$/.test(clean) && !/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(clean)) {
    return undefined;
  }
  const value = Number(
    /\.\d{3}(\D|$)/.test(clean) ? clean.replace(/\./g, '').replace(',', '.') : clean.replace(',', '.'),
  );
  return value <= 100_000 ? value : undefined;
}

/** As opções de sempre e, se for outra, a que já estava escolhida. */
export const withOwn = (values: readonly number[], own: number) =>
  values.includes(own) ? [...values] : [...values, own].sort((a, b) => a - b);

/** Só abre endereço de site. */
export function safeHref(raw?: string | null): string | null {
  try {
    const url = new URL((raw ?? '').trim());
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

// ----------------------------------------------------------------------------------------------------- os assuntos

export const TOPIC_KINDS: ReadonlyArray<Choice<ThreadKind>> = [
  { id: 'event', label: 'Como foi' },
  { id: 'good_news', label: 'Boa notícia' },
  { id: 'next_chat', label: 'Próxima conversa' },
  { id: 'goal_milestone', label: 'Objetivo' },
];
const TOPIC_LINE: Record<ThreadKind, string> = {
  event: 'Perguntar como foi',
  good_news: 'Comemorar de novo',
  goal_milestone: 'Marco do objetivo',
  next_chat: 'Quando vocês se virem',
};

/** "Comemorar de novo · lembrete em 15/01" */
export function topicLine(thread: RelationshipThreadItem, today: string): string {
  const what = TOPIC_LINE[thread.kind];
  if (!thread.remindAt) return what;
  return `${what} · ${thread.remindAt <= today ? 'está na hora' : `lembrete ${nearDay(thread.remindAt, today)}`}`;
}

/** A que está na hora, as da próxima conversa, as outras em aberto e as boas notícias guardadas. */
export function sortTopics(threads: RelationshipThreadItem[], today: string) {
  const reminder = nextReminder(threads, today);
  const now = reminder?.done ? reminder : null;
  const open = threads.filter((item) => item.status === 'open' && item.id !== now?.id);
  const far = '9999';
  return {
    now,
    chats: open.filter((item) => item.kind === 'next_chat'),
    later: open
      .filter((item) => item.kind !== 'next_chat')
      .sort((a, b) => (a.remindAt ?? far).localeCompare(b.remindAt ?? far)),
    goodNews: threads.filter((item) => item.kind === 'good_news' && item.savedForHardDays),
  };
}

// --------------------------------------------------------------------------------------------------- as anotações

export const CATEGORIES = (Object.entries(NOTE_CATEGORY_LABELS) as Array<[NoteCategory, string]>)
  .filter(([id]) => id !== 'inbox')
  .map(([id, label]): Choice<NoteCategory> => ({ id, label }));

/** As quatro gavetas mais prováveis para uma anotação solta; `all` mostra todas. */
export function drawersFor(note: RelationshipNoteItem, picked: NoteCategory, all: boolean) {
  if (all) return CATEGORIES;
  const likely = new Set<NoteCategory>([
    picked,
    ...(note.suggestedCategory ? [note.suggestedCategory] : []),
    'likes',
    'dislikes',
    'dreams',
    'general',
  ]);
  const few: NoteCategory[] = [...likely].filter((id) => id !== 'inbox').slice(0, 4);
  return CATEGORIES.filter((item) => few.includes(item.id));
}

export const originText = (origin: NoteOrigin, name: string) =>
  ({ she_told: `${name} contou`, i_noticed: 'Você percebeu', guess: 'Palpite seu' })[origin];

/** O que vale perguntar de novo: gosto ou tamanho antigo e palpite sem confirmação. */
export const toConfirm = (notes: RelationshipNoteItem[]) =>
  notes.filter(
    (note) => !note.inInbox && (note.needsReview || (note.origin === 'guess' && !note.confirmed)),
  );

const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** Sem acento nem maiúscula: "peonia" acha "Peônia". */
export const findNotes = (
  notes: RelationshipNoteItem[],
  words: string,
  category: NoteCategory | 'all',
) =>
  notes.filter(
    (note) =>
      (category === 'all' || note.category === category) &&
      plain(note.text).includes(plain(words.trim())),
  );

export const splitList = (raw: string) =>
  raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

// ------------------------------------------------------------------------------------------------------ o cuidado

export function sortCare(items: CareItemView[], today: string) {
  const helps = items.filter((item) => item.kind === 'discreet_help');
  const far = '9999';
  const open = helps
    .filter((item) => !item.helped && item.status === 'planned')
    .sort((a, b) => (a.scheduledDate ?? far).localeCompare(b.scheduledDate ?? far));
  const ask = open.find((item) => item.scheduledDate !== null && item.scheduledDate <= today) ?? null;
  const thanks = items.filter((item) => item.kind === 'gratitude');
  return {
    ask,
    planned: open.filter((item) => item !== ask),
    past: helps.filter((item) => item.helped || item.status !== 'planned'),
    toThank: thanks.filter((item) => !item.thanked),
    thanked: thanks.filter((item) => item.thanked),
  };
}

export function helpLine(item: CareItemView, today: string): string {
  const when = item.scheduledDate
    ? upperFirst(nearDay(item.scheduledDate, today)) +
      // sem reserva na agenda, a hora é só a padrão do servidor
      (item.routineCommitmentId ? ` às ${hourText(item.startMinute)}` : '')
    : 'Sem dia';
  return [when, item.heavyPeriodLabel, item.routineCommitmentId ? '“Reservado” na agenda' : '']
    .filter(Boolean)
    .join(' · ');
}

// ---------------------------------------------------------------------------------------------------- os presentes

export interface GiftStep {
  /** quantos dos passos já foram dados */
  done: number;
  of: number;
  button: string;
  status: GiftStatus;
  /** até que dia */
  by: string | null;
}

/** O próximo passo de um presente: comprar, embrulhar (só o que é objeto) e entregar. */
export function giftStep(gift: GiftView): GiftStep {
  const wraps = gift.kind === 'item';
  const of = wraps ? 3 : 2;
  const { buyByDate, wrapByDate, deliverByDate } = gift.timeline;
  if (gift.status === 'idea' || gift.status === 'planned') {
    return { done: 0, of, button: 'Comprei', status: 'bought', by: buyByDate ?? gift.targetDate };
  }
  if (gift.status === 'bought' && wraps) {
    return { done: 1, of, button: 'Embrulhei', status: 'wrapped', by: wrapByDate ?? gift.targetDate };
  }
  const by = deliverByDate ?? gift.targetDate ?? gift.experienceDate;
  return { done: of - 1, of, button: 'Entreguei', status: 'given', by };
}

/** O presente que pede alguma coisa antes: o do passo mais próximo, ou um já comprado. */
export function nextGift(gifts: GiftView[]): GiftView | null {
  const moving = gifts.filter(
    (gift) => gift.status !== 'given' && (giftStep(gift).by || giftStep(gift).done > 0),
  );
  const by = (gift: GiftView) => giftStep(gift).by ?? '9999';
  return moving.sort((a, b) => by(a).localeCompare(by(b)))[0] ?? null;
}

/** "Comprar até 04/02 · embrulhar em 16/02 · entregar em 18/02", só o que falta */
export function giftPlan(gift: GiftView): string {
  const { buyByDate, wrapByDate, deliverByDate } = gift.timeline;
  const { done } = giftStep(gift);
  const wraps = gift.kind === 'item';
  const parts = [
    done === 0 && buyByDate ? `comprar até ${shortDate(buyByDate)}` : '',
    wraps && done <= 1 && wrapByDate ? `embrulhar em ${shortDate(wrapByDate)}` : '',
    deliverByDate ? `entregar em ${shortDate(deliverByDate)}` : '',
  ].filter(Boolean);
  if (!parts.length && gift.targetDate) parts.push(`para ${shortDate(gift.targetDate)}`);
  return upperFirst(parts.join(' · '));
}

export const giftTag = (gift: GiftView, name: string) =>
  ({ she_asked: `${name} pediu`, my_idea: '', ai_suggestion: 'Da pesquisa' })[gift.origin];

export function giftLine(gift: GiftView): string {
  return [
    gift.status === 'bought' ? 'Comprado' : gift.status === 'wrapped' ? 'Embrulhado' : '',
    gift.kind === 'experience' ? 'Experiência' : '',
    gift.priceBrl === null ? '' : moneyText(gift.priceBrl),
    gift.validUntil ? `vale até ${shortDate(gift.validUntil)}` : '',
    gift.targetDate ? `para ${shortDate(gift.targetDate)}` : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export const sortDates = (dates: ImportantDateView[]) =>
  [...dates].sort((a, b) => a.schedule.daysUntil - b.schedule.daysUntil);

export const daysLeft = (days: number) =>
  days < 0 ? 'Já passou' : days === 0 ? 'É hoje' : days === 1 ? 'É amanhã' : `Faltam ${days} dias`;

// --------------------------------------------------------------------------------------------------- os encontros

/** O próximo, os outros marcados, um de cada ritual da semana e os que passaram sem resposta. */
export function sortBlocks(blocks: ProtectedBlockView[], today: string) {
  const open = blocks
    .filter((block) => block.status === 'scheduled')
    .sort((a, b) => a.date.localeCompare(b.date) || a.startMinute - b.startMinute);
  const ahead = open.filter((block) => block.date >= today);
  const next = ahead[0] ?? null;
  const rituals = new Map<string, ProtectedBlockView>();
  for (const block of ahead) {
    if (!block.isRitual) continue;
    const key = `${block.title}|${weekday(block.date)}|${block.startMinute}`;
    if (!rituals.has(key)) rituals.set(key, block);
  }
  return {
    next,
    others: ahead.filter((block) => !block.isRitual && block !== next),
    rituals: [...rituals.values()].filter((block) => block !== next),
    past: open.filter((block) => block.date < today).reverse(),
  };
}

/** "19h às 21h · mais 30 min de caminho" */
export function blockLine(block: ProtectedBlockView): string {
  const hours = `${hourText(block.startMinute)} às ${hourText(block.startMinute + block.durationMinutes)}`;
  return block.travelMinutes ? `${hours} · mais ${spanText(block.travelMinutes * 2)} de caminho` : hours;
}

const COST: Record<DateIdeaView['costLevel'], string> = {
  free: 'de graça',
  low: 'barato',
  medium: 'preço médio',
  high: 'especial',
};
const WEATHER: Record<DateIdeaView['weather'], string> = {
  any: '',
  indoor: 'lugar fechado',
  outdoor: 'ar livre',
};
const ENERGY: Record<DateIdeaView['energyRequired'], string> = {
  low: 'pouca energia',
  medium: '',
  high: 'muita energia',
};
/** "2h · de graça · ar livre" */
export const ideaLine = (idea: DateIdeaView) =>
  [
    spanText(idea.durationMinutes),
    idea.estimatedCostBrl === null ? COST[idea.costLevel] : moneyText(idea.estimatedCostBrl),
    WEATHER[idea.weather],
    ENERGY[idea.energyRequired],
  ]
    .filter(Boolean)
    .join(' · ');

/** os motivos da sugestão sem o que a linha já diz: o tempo livre aparece uma vez só, em cima */
export const shortReasons = (reasons: string[]): string[] =>
  reasons
    .filter((reason) => reason && !/^(Cabe nos|Algo novo)/.test(reason))
    .map((reason) =>
      (reason.charAt(0).toLowerCase() + reason.slice(1))
        .replace('sua Energia atual', 'sua energia')
        .replace(/\.$/, ''),
    );

export type IdeaFilter = 'all' | 'new' | 'repeat';
export const filterIdeas = (ideas: DateIdeaView[], filter: IdeaFilter) =>
  ideas.filter((idea) =>
    filter === 'new' ? !idea.tried : filter === 'repeat' ? idea.wantToRepeat : true,
  );

// ------------------------------------------------------------------------------------------------------- o diário

type Answer =
  | 'whatWasGood'
  | 'whatSheMentioned'
  | 'whatToSayToHer'
  | 'whatIFeel'
  | 'whatINeed'
  | 'whatIWantToTalk'
  | 'facts'
  | 'neutralObserverView'
  | 'obstaclesNextTime'
  | 'whatToAskHer';
export interface Question {
  field: Answer;
  ask: string;
  /** o nome curto, para reler depois */
  label: string;
}

export const REFLECTIONS: ReadonlyArray<{ id: ReflectionKind; title: string; line: string }> = [
  { id: 'weekly', title: 'Como foi a semana', line: '3 perguntas · uns 3 minutos' },
  { id: 'my_side', title: 'Meu lado', line: 'O que você sente e quer conversar' },
  { id: 'after_fight', title: 'Visão de fora', line: 'Depois de uma briga, já com calma' },
];
export const reflectionTitle = (kind: ReflectionKind) =>
  REFLECTIONS.find((item) => item.id === kind)!.title;

export function questionsOf(kind: ReflectionKind, name: string): Question[] {
  if (kind === 'weekly') {
    return [
      { field: 'whatWasGood', ask: 'O que foi bom nesta semana?', label: 'O que foi bom' },
      {
        field: 'whatSheMentioned',
        ask: `O que ${name} comentou que merece atenção?`,
        label: `O que ${name} comentou`,
      },
      {
        field: 'whatToSayToHer',
        ask: `O que você quer dizer a ${name}?`,
        label: 'O que quero dizer',
      },
    ];
  }
  if (kind === 'my_side') {
    return [
      { field: 'whatIFeel', ask: 'O que você sente?', label: 'O que sinto' },
      { field: 'whatINeed', ask: 'Do que você precisa?', label: 'Do que preciso' },
      {
        field: 'whatIWantToTalk',
        ask: 'O que você quer conversar?',
        label: 'O que quero conversar',
      },
    ];
  }
  return [
    { field: 'facts', ask: 'O que aconteceu? Só os fatos.', label: 'Os fatos' },
    {
      field: 'neutralObserverView',
      ask: 'Como alguém que quer o bem dos dois contaria essa história?',
      label: 'Visão de fora',
    },
    {
      field: 'obstaclesNextTime',
      ask: 'O que pode atrapalhar pensar assim na próxima vez?',
      label: 'O que pode atrapalhar',
    },
    {
      field: 'whatToAskHer',
      ask: `O que você quer perguntar a ${name}?`,
      label: 'O que quero perguntar',
    },
  ];
}

/** Tudo o que foi respondido. */
export const answersOf = (reflection: ReflectionView, name: string) =>
  questionsOf(reflection.kind, name)
    .map(({ field, label }) => ({ label, text: reflection[field] ?? '' }))
    .filter(({ text }) => text.trim());

/** As gratidões dos últimos sete dias. */
export const weekGratitudes = (items: CareItemView[], today: string) =>
  items.filter(
    (item) => item.kind === 'gratitude' && item.createdAt.slice(0, 10) > shiftDateKey(today, -7),
  );
