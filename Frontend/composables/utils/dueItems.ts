// Registros com vencimento (Fase 17B, item 9): documentos, contas, assinaturas, casa e carro num cadastro só, sem valores.
// Regras puras, sem tela.
import { addDays, dayToDate, type DayKey } from '~/composables/utils/dayKeys';

export type DueKind = 'document' | 'bill' | 'subscription' | 'home' | 'car' | 'other';

export interface DueItem {
  id: string;
  name: string;
  kind: DueKind;
  dueOn: DayKey;
  /** De quantos em quantos meses volta; `null`: uma vez só. */
  everyMonths: number | null;
  noticeDays: number;
  note: string | null;
  doneOn: DayKey | null;
  /** Não repete e já foi resolvido. */
  closed: boolean;
}
export type DueDraft = Omit<DueItem, 'id' | 'doneOn' | 'closed'> & { id?: string };

interface KindInfo {
  title: string;
  icon: string;
  /** O que a pessoa diz ao resolver. */
  done: string;
  /** Como costuma ser: a sugestão ao criar. */
  everyMonths: number | null;
  noticeDays: number;
  example: string;
}

export const DUE_KINDS: Readonly<Record<DueKind, KindInfo>> = {
  document: {
    title: 'Documento',
    icon: '📄',
    done: 'Renovei',
    everyMonths: null,
    noticeDays: 30,
    example: 'Passaporte',
  },
  bill: {
    title: 'Conta',
    icon: '🧾',
    done: 'Paguei',
    everyMonths: 1,
    noticeDays: 3,
    example: 'Conta de luz',
  },
  subscription: {
    title: 'Assinatura',
    icon: '🔁',
    done: 'Resolvi',
    everyMonths: 1,
    noticeDays: 3,
    example: 'Serviço de música',
  },
  home: {
    title: 'Casa',
    icon: '🏠',
    done: 'Resolvi',
    everyMonths: 12,
    noticeDays: 7,
    example: 'Trocar o filtro de água',
  },
  car: {
    title: 'Carro',
    icon: '🚗',
    done: 'Resolvi',
    everyMonths: 12,
    noticeDays: 15,
    example: 'Licenciamento',
  },
  other: {
    title: 'Outro',
    icon: '📌',
    done: 'Resolvi',
    everyMonths: null,
    noticeDays: 7,
    example: 'Garantia da geladeira',
  },
};

/** "Todo mês", "A cada 3 meses", "Todo ano", "A cada 5 anos". */
export function repeatText(everyMonths: number | null): string {
  if (!everyMonths) return 'Não repete';
  if (everyMonths === 1) return 'Todo mês';
  if (everyMonths === 12) return 'Todo ano';
  return everyMonths % 12 ? `A cada ${everyMonths} meses` : `A cada ${everyMonths / 12} anos`;
}
export const noticeText = (days: number): string =>
  days === 0 ? 'Só no dia' : days === 1 ? '1 dia antes' : `${days} dias antes`;

const REPEATS = [null, 1, 2, 3, 6, 12, 24, 60, 120];
const NOTICES = [0, 1, 3, 7, 15, 30, 60, 90];

/** As opções de sempre, mais a que o registro já tem, se for outra. */
const withOwn = <T extends number | null>(values: readonly T[], own: T): T[] =>
  values.includes(own) ? [...values] : [...values, own].sort((a, b) => Number(a ?? 0) - Number(b ?? 0));
export const repeatOptions = (own: number | null) =>
  withOwn<number | null>(REPEATS, own).map((value) => ({ value, title: repeatText(value) }));
export const noticeOptions = (own: number) =>
  withOwn(NOTICES, own).map((value) => ({ value, title: noticeText(value) }));

const daysBetween = (from: DayKey, to: DayKey) =>
  Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / 86_400_000);

/** "vence hoje", "vence em 5 dias", "venceu há 3 dias". */
export function dueText(dueOn: DayKey, today: DayKey): string {
  const days = daysBetween(today, dueOn);
  if (days === 0) return 'vence hoje';
  if (days === 1) return 'vence amanhã';
  if (days > 1) return `vence em ${days} dias`;
  return days === -1 ? 'venceu ontem' : `venceu há ${-days} dias`;
}

/** "10/03/2027" */
export const fullDay = (day: DayKey): string => day.split('-').reverse().join('/');

/** Quantos dias à frente contam como "chegando". */
export const SOON_DAYS = 30;

export interface DueGroup {
  id: 'late' | 'soon' | 'later' | 'closed';
  title: string;
  items: DueItem[];
}
/** A lista já vem na ordem do servidor. Os grupos vazios não aparecem. */
export function groupDue(items: readonly DueItem[], today: DayKey): DueGroup[] {
  const soon = addDays(today, SOON_DAYS);
  const of = (test: (item: DueItem) => boolean) => items.filter(test);
  const groups: DueGroup[] = [
    { id: 'late', title: 'Já venceram', items: of((i) => !i.closed && i.dueOn < today) },
    {
      id: 'soon',
      title: `Próximos ${SOON_DAYS} dias`,
      items: of((i) => !i.closed && i.dueOn >= today && i.dueOn <= soon),
    },
    { id: 'later', title: 'Mais para a frente', items: of((i) => !i.closed && i.dueOn > soon) },
    { id: 'closed', title: 'Resolvidos', items: of((i) => i.closed) },
  ];
  return groups.filter((group) => group.items.length);
}

/** O que já venceu e o que vence até `until`, para a revisão da semana. */
export const dueUntil = (items: readonly DueItem[], until: DayKey): DueItem[] =>
  items.filter((item) => !item.closed && item.dueOn <= until);

/** A chave do aviso que cabe hoje, ou `null`: um com a antecedência escolhida e outro no dia. A mesma conta do servidor. */
export function dueNoticeKey(item: DueItem, today: DayKey): string | null {
  if (item.closed || today < addDays(item.dueOn, -item.noticeDays)) return null;
  return `${item.id}:${item.dueOn}:${today < item.dueOn ? 'ahead' : 'day'}`;
}
