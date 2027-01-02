// As regras do Mercado no celular: a barraca, a lista por setor, a despensa, o dia de cozinhar e os lembretes.
import { shiftDateKey, type GroceryAisle } from '~/features/home/kitchen.types';
import { dayShort } from '~/features/home/phoneKitchen';
import { DAY_NAMES, hourText } from '~/features/training/phoneTraining';
import { plural, type WeekDay } from '~/features/training/phoneTrainingPages';
import type {
  BatchPrepPlan,
  BatchPrepStep,
  KitchenReminder,
  PantryItem,
  PantryLocation,
  PrepPhase,
  ShoppingListItem,
} from './market.types';

export const AISLES: ReadonlyArray<{ id: GroceryAisle; label: string; from: string }> = [
  { id: 'produce', label: 'Horta', from: 'pela horta' },
  { id: 'meat', label: 'Açougue', from: 'pelo açougue' },
  { id: 'dairy', label: 'Laticínios', from: 'pelos laticínios' },
  { id: 'pantry', label: 'Mercearia', from: 'pela mercearia' },
  { id: 'bakery', label: 'Padaria', from: 'pela padaria' },
  { id: 'frozen', label: 'Congelados', from: 'pelos congelados' },
  { id: 'other', label: 'Outros', from: 'pelo resto' },
];
export const aisleLabel = (id: GroceryAisle) => AISLES.find((aisle) => aisle.id === id)!.label;

// ------------------------------------------------------------------------------------------------------- a barraca

export interface Crate {
  id: GroceryAisle;
  label: string;
  /** quantos itens faltam pegar */
  missing: number;
  /** tinha itens e já pegou todos */
  done: boolean;
}

/** Os cinco caixotes de sempre; Congelados e Outros só aparecem quando há algo deles na lista. */
export function crates(items: ShoppingListItem[]): Crate[] {
  return AISLES.map(({ id, label }) => {
    const all = items.filter((item) => item.aisle === id);
    const missing = all.filter((item) => !item.checked).length;
    return { id, label, missing, total: all.length, done: all.length > 0 && !missing };
  })
    .filter((crate) => crate.total || (crate.id !== 'frozen' && crate.id !== 'other'))
    .map(({ id, label, missing, done }) => ({ id, label, missing, done }));
}

/** "Comece pela horta" e os nomes do que falta nela. Nulo quando não falta nada. */
export function nextAisle(items: ShoppingListItem[]): { lead: string; names: string } | null {
  const aisle = AISLES.find(({ id }) => items.some((item) => item.aisle === id && !item.checked));
  if (!aisle) return null;
  const names = items.filter((item) => item.aisle === aisle.id && !item.checked).map((i) => i.name);
  return {
    lead: `${items.some((item) => item.checked) ? 'Continue' : 'Comece'} ${aisle.from}`,
    names: names.join(', ').toLowerCase(),
  };
}

// ------------------------------------------------------------------------------------------------------- a lista

/** O que aparece na lista, por setor: o que falta e o que acabou de ser marcado, que ainda não saiu do lugar. */
export function listGroups(items: ShoppingListItem[], lingering: ReadonlySet<string>) {
  return AISLES.map((aisle) => {
    const own = items.filter((item) => item.aisle === aisle.id);
    return {
      ...aisle,
      missing: own.filter((item) => !item.checked).length,
      items: own.filter((item) => !item.checked || lingering.has(item.id)),
    };
  }).filter((group) => group.items.length);
}

export const amountText = (quantity: number, unit: string) =>
  `${quantity.toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ${unit}`.trim();

export function itemLine(item: ShoppingListItem): string {
  return [
    item.pantryDeducted > 0 && `tem ${amountText(item.pantryDeducted, item.unit)}`,
    item.recipeTitles.join(', '),
  ]
    .filter(Boolean)
    .join(' · ');
}

// ------------------------------------------------------------------------------------------------------- a despensa

export type PantryFilter = 'all' | 'expiring' | 'low';
export type PantryTone = 'bad' | 'warn' | 'low' | '';

const isLow = (item: PantryItem) => item.status !== 'in_stock';
const isExpiring = (item: PantryItem) =>
  item.status !== 'out' && (item.expiryState === 'expired' || item.expiryState === 'expiring_soon');

export const pantryFits: Record<PantryFilter, (item: PantryItem) => boolean> = {
  all: () => true,
  expiring: isExpiring,
  low: isLow,
};

/** A etiqueta de um item: o que já venceu, o que vence logo ou o que está no fim. */
export function pantryTag(item: PantryItem): { text: string; tone: PantryTone } {
  const days = item.daysLeft;
  if (item.status === 'out') return { text: 'acabou', tone: 'bad' };
  if (isExpiring(item) && days !== null) {
    if (days < -1) return { text: `venceu há ${-days} dias`, tone: 'bad' };
    if (days === -1) return { text: 'venceu ontem', tone: 'bad' };
    if (days === 0) return { text: 'vence hoje', tone: 'warn' };
    return { text: days === 1 ? 'vence amanhã' : `vence em ${days} dias`, tone: 'warn' };
  }
  return item.status === 'low' ? { text: 'acabando', tone: 'low' } : { text: '', tone: '' };
}

const PLACES: ReadonlyArray<{ id: PantryLocation; label: string }> = [
  { id: 'fridge', label: 'Geladeira' },
  { id: 'freezer', label: 'Congelador' },
  { id: 'pantry', label: 'Armário' },
];
export const PANTRY_PLACES = PLACES;

const TONE_ORDER: PantryTone[] = ['bad', 'warn', 'low', ''];
const rank = (item: PantryItem) => TONE_ORDER.indexOf(pantryTag(item).tone);

/** Por lugar da casa, com o que pede atenção em cima. */
export function pantryGroups(items: PantryItem[], filter: PantryFilter) {
  return PLACES.map((place) => ({
    ...place,
    items: items
      .filter((item) => item.storageLocation === place.id && pantryFits[filter](item))
      .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'pt-BR')),
  })).filter((group) => group.items.length);
}

export const shortDate = (key: string) => `${key.slice(8)}/${key.slice(5, 7)}`;

export function pantryLine(item: PantryItem): string {
  const until = item.expiresOn && item.expiryState === 'ok' ? ` · até ${shortDate(item.expiresOn)}` : '';
  return `${amountText(item.quantity, item.unit)}${until}`;
}

export function pantryStatus(items: PantryItem[] | undefined): string {
  if (!items?.length) return 'Vazia';
  const soon = items.filter(isExpiring).length;
  if (soon) return soon === 1 ? '1 vence logo' : `${soon} vencem logo`;
  return plural(items.length, 'item', 'itens');
}

/** 300 g anda de 50 em 50; 1,5 kg, de meio em meio */
export function quantityStep(quantity: number, unit: string): number {
  if (/^(g|gramas?|ml)$/i.test(unit.trim())) return 50;
  return /^(kg|quilos?|l|litros?)$/i.test(unit.trim()) || !Number.isInteger(quantity) ? 0.5 : 1;
}

// ------------------------------------------------------------------------------------------------------- o dia de cozinhar

const PHASES: ReadonlyArray<{ id: PrepPhase; label: string }> = [
  { id: 'mise_en_place', label: 'Separar' },
  { id: 'cook', label: 'Cozinhar' },
  { id: 'portion', label: 'Dividir' },
  { id: 'store', label: 'Guardar' },
];

export function cookGroups(steps: BatchPrepStep[]) {
  return PHASES.map((phase) => {
    const own = steps.filter((step) => step.phase === phase.id).sort((a, b) => a.order - b.order);
    return { ...phase, steps: own, minutes: own.reduce((sum, step) => sum + step.estimatedMinutes, 0) };
  }).filter((group) => group.steps.length);
}

const qty = (n: number) => n.toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export function stepLine(step: BatchPrepStep): string {
  const portions = step.fridgePortions + step.freezerPortions;
  if (step.phase === 'cook' && portions) {
    return `${qty(portions)} ${portions === 1 ? 'porção' : 'porções'}`;
  }
  const places = [
    step.fridgePortions && `${qty(step.fridgePortions)} na geladeira`,
    step.freezerPortions && `${qty(step.freezerPortions)} no congelador`,
  ].filter(Boolean);
  return step.phase === 'portion' && places.length ? places.join(' · ') : step.instruction;
}

/** 1h30, 45 min */
export function lengthText(minutes: number): string {
  return minutes < 60 ? `${minutes} min` : hourText(minutes);
}

export function cookStatus(plan: BatchPrepPlan | null, today: string): string {
  if (!plan?.steps.length) return 'Sem receitas';
  if (plan.steps.every((step) => step.done)) return 'Tudo pronto';
  if (plan.prepDate < today) return 'Marcar o dia';
  const day = dayShort(plan.prepDate, today).replace(/ \d+$/, '').toLowerCase();
  return `${day} às ${hourText(plan.startMinute)}`;
}

const dayIndex = (key: string) => (new Date(`${key}T12:00:00Z`).getUTCDay() + 6) % 7;

/** Os dias para cozinhar a semana: do domingo antes dela até o sábado. Um dia salvo no domingo do fim também cabe. */
export function cookDays(weekStart: string, prepDate: string, today: string): WeekDay[] {
  const start = prepDate === shiftDateKey(weekStart, 6) ? weekStart : shiftDateKey(weekStart, -1);
  return DAY_NAMES.map((_, i) => {
    const key = shiftDateKey(start, i);
    const name = DAY_NAMES[dayIndex(key)]!;
    return {
      key,
      name,
      letter: name.slice(0, 3).toLowerCase(),
      number: Number(key.slice(8)),
      today: key === today,
      past: key < today,
      sessions: [],
    };
  });
}

// ------------------------------------------------------------------------------------------------------- os lembretes

export interface ReminderRow {
  id: string;
  title: string;
  detail: string;
  when: string;
  date: string;
  open: boolean;
}

/** Os lembretes de hoje em diante. O de comprar conta o que falta agora e some quando não falta nada. */
export function reminderRows(
  reminders: KitchenReminder[] | undefined,
  missing: number,
  today: string,
): ReminderRow[] {
  return (reminders ?? [])
    .filter((one) => one.remindDate >= today && (one.kind !== 'buy_missing' || missing > 0))
    .map((one) => ({
      id: one.id,
      title: one.kind === 'buy_missing' ? 'Comprar o que falta' : one.title,
      detail: one.kind === 'buy_missing' ? `${plural(missing, 'item', 'itens')} na lista` : one.detail,
      when: `${dayShort(one.remindDate, today)} às ${hourText(one.remindMinute)}`,
      date: one.remindDate,
      open: one.status === 'pending',
    }))
    .sort((a, b) => Number(b.open) - Number(a.open));
}

export function reminderStatus(rows: ReminderRow[], today: string): string {
  const open = rows.filter((row) => row.open);
  if (!open.length) return 'Nenhum agora';
  const now = open.filter((row) => row.date === today).length;
  return now ? `${now} para hoje` : plural(open.length, 'marcado', 'marcados');
}

const LAST_HOUR = 22;
/** As horas que ainda dão tempo: hoje, só as que não passaram. */
export function reminderHours(date: string, today: string, minute: number) {
  const first = date === today ? Math.floor(minute / 60) + 1 : 6;
  return Array.from({ length: Math.max(0, LAST_HOUR - first + 1) }, (_, i) => ({
    id: String((first + i) * 60),
    label: `${first + i}h`,
  }));
}

/** Oito dias para escolher, sem o de hoje quando a noite já acabou. */
export function reminderDays(today: string, minute: number) {
  return Array.from({ length: 8 }, (_, i) => shiftDateKey(today, i))
    .filter((key) => reminderHours(key, today, minute).length)
    .map((key) => ({ id: key, label: dayShort(key, today) }));
}

// ------------------------------------------------------------------------------------------------------- a semana

const WEEKS_AWAY: Record<number, string> = {
  [-1]: 'Semana passada',
  0: 'Esta semana',
  1: 'Semana que vem',
};
const weeksAway = (weekStart: string, thisMonday: string) =>
  Math.round((Date.parse(weekStart) - Date.parse(thisMonday)) / (7 * 86_400_000));

export const weekName = (weekStart: string, thisMonday: string) =>
  WEEKS_AWAY[weeksAway(weekStart, thisMonday)] ?? '';

export function shoppingTitle(weekStart: string, thisMonday: string): string {
  const away = weeksAway(weekStart, thisMonday);
  if (away === 0) return 'Compras desta semana';
  if (away === 1) return 'Compras da semana que vem';
  return `Compras de ${shortDate(weekStart)} a ${shortDate(shiftDateKey(weekStart, 6))}`;
}
