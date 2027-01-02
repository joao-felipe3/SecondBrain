// As regras do Quarto no celular: o lembrete da vez, a situação de cada lugar e os porta-retratos da prateleira.
import { DAY_NAMES, hourText } from '~/features/training/phoneTraining';
import { shiftDateKey } from '~/features/home/kitchen.types';
import type { CareItemView, GiftView, ImportantDateView } from './care-gifts.types';
import type { ProtectedBlockView } from './dates-time.types';
import type {
  PersonRole,
  RelationshipNoteItem,
  RelationshipPersonItem,
  RelationshipThreadItem,
  ThreadKind,
} from './relationships.types';

/** os lugares que o Quarto abre no celular; os nomes são os das abas do computador */
export type RoomPlace = 'capture' | 'map' | 'care' | 'gifts' | 'dates' | 'journal';

const FRAME_COLORS = ['#9a4a3c', '#4f7a6a', '#4c6c92', '#8a6a2c', '#6d5285', '#7a5a44'] as const;
export const frameColor = (index: number) => FRAME_COLORS[index % FRAME_COLORS.length]!;
export const initialOf = (name: string) => ([...name.trim()][0] ?? '?').toUpperCase();

/** Família e amigos têm só o que faz sentido para eles; o resto é do par. */
export const placesFor = (role: PersonRole): RoomPlace[] =>
  role === 'partner'
    ? ['capture', 'map', 'care', 'gifts', 'dates', 'journal']
    : ['capture', 'map', 'gifts'];

// ------------------------------------------------------------------------------------------------------- os dias

export const shortDate = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

/** "hoje", "ontem", "amanhã", "sábado" (dentro de uma semana) ou "em 18/02" */
export function nearDay(date: string, today: string): string {
  if (date === today) return 'hoje';
  if (date === shiftDateKey(today, -1)) return 'ontem';
  if (date === shiftDateKey(today, 1)) return 'amanhã';
  if (date > today && date <= shiftDateKey(today, 6)) {
    return DAY_NAMES[(new Date(`${date}T12:00:00Z`).getUTCDay() + 6) % 7]!.toLowerCase();
  }
  return `em ${shortDate(date)}`;
}

// ------------------------------------------------------------------------------------------------------- o lembrete

const THREAD_ASK: Record<ThreadKind, { ask: string; done: string; verb: [past: string, next: string] }> =
  {
    event: { ask: 'Pergunte como foi', done: 'Perguntei', verb: ['foi', 'vai ser'] },
    good_news: { ask: 'Comemore de novo', done: 'Comemorei', verb: ['foi', 'vai ser'] },
    goal_milestone: {
      ask: 'Pergunte do objetivo',
      done: 'Perguntei',
      verb: ['o marco foi', 'o marco é'],
    },
    next_chat: { ask: 'Para a próxima conversa', done: 'Já falei', verb: ['foi', 'vocês se veem'] },
  };

export interface RoomReminder {
  id: string;
  title: string;
  line: string;
  /** o botão que dá baixa; nulo enquanto o dia do lembrete não chega */
  done: string | null;
}

/** O assunto que está na hora; sem nenhum, o próximo que tem dia marcado. */
export function nextReminder(threads: RelationshipThreadItem[], today: string): RoomReminder | null {
  const thread = threads
    .filter((item) => item.status === 'open' && item.remindAt)
    .sort((a, b) => a.remindAt!.localeCompare(b.remindAt!))[0];
  if (!thread) return null;
  const { ask, done, verb } = THREAD_ASK[thread.kind];
  const due = thread.remindAt! <= today;
  const day = thread.targetDate;
  const when = day ? `${verb[day < today ? 0 : 1]} ${nearDay(day, today)}` : '';
  const line = due
    ? [ask, when].filter(Boolean).join(' · ')
    : `Lembrete ${nearDay(thread.remindAt!, today)}${when ? ` · ${when}` : ''}`;
  return { id: thread.id, title: thread.title, line, done: due ? done : null };
}

// ------------------------------------------------------------------------------------------------------- os lugares

export interface PlaceStatus {
  text: string;
  /** pede atenção hoje */
  hot?: boolean;
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const first = <T>(items: T[], key: (item: T) => string): T | undefined =>
  [...items].sort((a, b) => key(a).localeCompare(key(b)))[0];

export function topicsStatus(
  threads: RelationshipThreadItem[],
  notes: RelationshipNoteItem[],
  today: string,
): PlaceStatus {
  const open = threads.filter((item) => item.status === 'open');
  const hot = open.some((item) => item.remindAt && item.remindAt <= today);
  if (open.length) return { text: `${open.length} em aberto`, hot };
  const loose = notes.filter((note) => note.inInbox).length;
  return { text: loose ? `${loose} a organizar` : 'nada em aberto' };
}

export const mapStatus = (notes: RelationshipNoteItem[]): PlaceStatus => ({
  text: notes.length ? count(notes.length, 'anotação', 'anotações') : 'comece por aqui',
});

export function careStatus(items: CareItemView[], today: string): PlaceStatus {
  const open = items.filter((item) => item.kind === 'discreet_help' && item.status === 'planned');
  if (open.some((item) => item.scheduledDate === today)) return { text: 'ajuda para hoje', hot: true };
  if (open.some((item) => item.scheduledDate === shiftDateKey(today, -1))) {
    return { text: 'ajudou ontem?', hot: true };
  }
  return { text: open.length ? count(open.length, 'marcado', 'marcados') : 'nada marcado' };
}

export function giftsStatus(dates: ImportantDateView[], gifts: GiftView[], today: string): PlaceStatus {
  const late = gifts.some((gift) => {
    const buyBy = gift.timeline?.buyByDate ?? gift.buyByDate;
    return ['idea', 'planned'].includes(gift.status) && buyBy !== null && buyBy <= today;
  });
  if (late) return { text: 'hora de comprar', hot: true };
  const next = first(
    dates.filter((date) => date.schedule.nextOccurrence >= today),
    (date) => date.schedule.nextOccurrence,
  );
  if (next) {
    const day = next.schedule.nextOccurrence;
    return { text: `data ${nearDay(day, today)}`, hot: day <= shiftDateKey(today, 1) };
  }
  return { text: gifts.length ? count(gifts.length, 'ideia', 'ideias') : 'datas e ideias' };
}

export function datesStatus(blocks: ProtectedBlockView[], ideas: number, today: string): PlaceStatus {
  const next = first(
    blocks.filter((block) => block.status === 'scheduled' && block.date >= today),
    (block) => `${block.date} ${String(block.startMinute).padStart(4, '0')}`,
  );
  if (next) {
    const day = nearDay(next.date, today).replace(/^em /, '');
    return { text: `${day} às ${hourText(next.startMinute)}`, hot: next.date === today };
  }
  return { text: ideas ? count(ideas, 'ideia', 'ideias') : 'nada marcado' };
}

/** `days`: os dias dos momentos e das reflexões */
export function journalStatus(days: string[], today: string): PlaceStatus {
  const last = [...days].sort().at(-1);
  if (!last) return { text: 'em branco' };
  return { text: `último ${last > today ? `em ${shortDate(last)}` : nearDay(last, today)}` };
}

/** O intervalo de contato que a pessoa digitou; fora do que o servidor aceita, sem lembrete. */
export function contactEvery(text: string): number | null {
  const days = Number(text.trim());
  return Number.isInteger(days) && days >= 3 && days <= 365 ? days : null;
}

export const contactLine = (person: RelationshipPersonItem) =>
  person.lastTopic
    ? `Último assunto: ${person.lastTopic}`
    : person.checkInIntervalDays
      ? `A cada ${person.checkInIntervalDays} dias`
      : 'Sem lembrete combinado';
