import { describe, expect, it } from 'vitest';
import type {
  BatchPrepPlan,
  BatchPrepStep,
  KitchenReminder,
  PantryItem,
  ShoppingListItem,
} from '~/features/market/market.types';
import {
  cookDays,
  cookGroups,
  cookStatus,
  crates,
  itemLine,
  listGroups,
  nextAisle,
  pantryGroups,
  pantryLine,
  pantryStatus,
  pantryTag,
  quantityStep,
  reminderDays,
  reminderHours,
  reminderRows,
  reminderStatus,
  shoppingTitle,
  stepLine,
  weekName,
} from '~/features/market/phoneMarket';

const TODAY = '2026-12-30';
const MONDAY = '2026-12-28';
const item = (id: string, over: Partial<ShoppingListItem> = {}): ShoppingListItem => ({
  id,
  name: id,
  quantity: 1,
  unit: 'un',
  aisle: 'produce',
  neededQuantity: 1,
  pantryDeducted: 0,
  checked: false,
  manual: false,
  recipeTitles: [],
  addedToPantry: false,
  ...over,
});
const stock = (id: string, over: Partial<PantryItem> = {}): PantryItem => ({
  id,
  name: id,
  quantity: 1,
  unit: 'un',
  aisle: 'pantry',
  status: 'in_stock',
  storageLocation: 'pantry',
  expiresOn: null,
  expiryState: 'none',
  daysLeft: null,
  notes: '',
  ...over,
});
const step = (over: Partial<BatchPrepStep>): BatchPrepStep => ({
  id: 's',
  order: 1,
  recipeId: null,
  recipeTitle: 'Sopa',
  phase: 'cook',
  instruction: 'Cozinhe.',
  estimatedMinutes: 30,
  fridgePortions: 0,
  freezerPortions: 0,
  done: false,
  ...over,
});
const plan = (over: Partial<BatchPrepPlan> = {}): BatchPrepPlan => ({
  id: 'p',
  weekStart: MONDAY,
  prepDate: '2026-12-31',
  startMinute: 900,
  durationMinutes: 90,
  routineCommitmentId: null,
  steps: [step({})],
  reminders: [],
  ...over,
});
const reminder = (id: string, over: Partial<KitchenReminder> = {}): KitchenReminder => ({
  id,
  kind: 'custom',
  title: id,
  detail: '',
  remindDate: TODAY,
  remindMinute: 1200,
  targetDate: '2026-12-31',
  status: 'pending',
  ...over,
});

describe('a barraca e a lista', () => {
  it('conta o que falta por setor e só mostra Congelados e Outros quando há algo deles', () => {
    const list = [item('a'), item('b', { checked: true }), item('c', { aisle: 'meat', checked: true })];
    const shown = crates(list);
    expect(shown.map((c) => c.label)).toEqual([
      'Horta',
      'Açougue',
      'Laticínios',
      'Mercearia',
      'Padaria',
    ]);
    expect(shown.slice(0, 3).map(({ missing, done }) => [missing, done])).toEqual([
      [1, false],
      [0, true],
      [0, false],
    ]);
    expect(crates([item('gelo', { aisle: 'frozen' })]).at(-1)?.label).toBe('Congelados');
  });

  it('diz por onde começar e, depois do primeiro visto, por onde continuar', () => {
    const meat = item('Frango', { aisle: 'meat' });
    expect(nextAisle([meat, item('Maçã')])).toEqual({ lead: 'Comece pela horta', names: 'maçã' });
    expect(nextAisle([meat, item('Maçã', { checked: true })])?.lead).toBe('Continue pelo açougue');
    expect(nextAisle([item('Maçã', { checked: true })])).toBeNull();
  });

  it('esconde o marcado, menos o que acabou de ser tocado', () => {
    const list = [item('a', { checked: true }), item('b', { checked: true }), item('c')];
    const [group] = listGroups(list, new Set(['a']));
    expect(group!.items.map((i) => i.id)).toEqual(['a', 'c']);
    expect(group!.missing).toBe(1);
    expect(listGroups([list[0]!], new Set())).toEqual([]);
  });

  it('conta o que já tem em casa e para qual prato é', () => {
    expect(
      itemLine(item('a', { pantryDeducted: 300, unit: 'g', recipeTitles: ['Sopa', 'Torta'] })),
    ).toBe('tem 300 g · Sopa, Torta');
    expect(itemLine(item('a'))).toBe('');
  });

  it('dá nome à semana', () => {
    expect(weekName('2027-01-04', MONDAY)).toBe('Semana que vem');
    expect(weekName('2027-01-11', MONDAY)).toBe('');
    expect(shoppingTitle(MONDAY, MONDAY)).toBe('Compras desta semana');
    expect(shoppingTitle('2027-01-04', MONDAY)).toBe('Compras da semana que vem');
    expect(shoppingTitle('2026-12-21', MONDAY)).toBe('Compras de 21/12 a 27/12');
  });
});

describe('a despensa', () => {
  const soon = (daysLeft: number) =>
    stock('x', { daysLeft, expiryState: daysLeft < 0 ? 'expired' : 'expiring_soon' });

  it('etiqueta o que pede atenção', () => {
    expect([-4, -1, 0, 1, 3].map((n) => pantryTag(soon(n)).text)).toEqual([
      'venceu há 4 dias',
      'venceu ontem',
      'vence hoje',
      'vence amanhã',
      'vence em 3 dias',
    ]);
    expect(pantryTag(stock('x', { status: 'low' })).text).toBe('acabando');
    // acabou: já não importa quando venceria
    expect(pantryTag({ ...soon(-1), status: 'out' }).text).toBe('acabou');
    expect(pantryTag(stock('x')).text).toBe('');
  });

  it('separa por lugar, com o urgente em cima, e filtra', () => {
    const items = [
      stock('Arroz'),
      stock('Café', { status: 'low' }),
      { ...soon(1), name: 'Creme', storageLocation: 'fridge' as const },
    ];
    expect(pantryGroups(items, 'all').map((g) => [g.label, g.items.map((i) => i.name)])).toEqual([
      ['Geladeira', ['Creme']],
      ['Armário', ['Café', 'Arroz']],
    ]);
    expect(pantryGroups(items, 'low').map((g) => g.label)).toEqual(['Armário']);
    expect(pantryGroups(items, 'expiring').map((g) => g.label)).toEqual(['Geladeira']);
    expect(pantryStatus(items)).toBe('1 vence logo');
    expect(pantryStatus([items[0]!])).toBe('1 item');
    expect(pantryStatus([])).toBe('Vazia');
  });

  it('mostra a quantidade e a validade que ainda está longe', () => {
    const far = stock('x', { quantity: 1.5, unit: 'kg', expiresOn: '2027-02-20', expiryState: 'ok' });
    expect(pantryLine(far)).toBe('1,5 kg · até 20/02');
    expect([quantityStep(300, 'g'), quantityStep(1, 'kg'), quantityStep(0.5, 'un')]).toEqual([
      50, 0.5, 0.5,
    ]);
    expect(quantityStep(4, 'un')).toBe(1);
  });
});

describe('o dia de cozinhar', () => {
  it('agrupa os passos e soma os minutos', () => {
    const groups = cookGroups([
      step({ id: 'b', order: 3 }),
      step({ id: 'a', order: 2 }),
      step({ id: 'm', phase: 'mise_en_place', estimatedMinutes: 10 }),
    ]);
    expect(groups.map((g) => [g.label, g.minutes, g.steps.map((s) => s.id)])).toEqual([
      ['Separar', 10, ['m']],
      ['Cozinhar', 60, ['a', 'b']],
    ]);
  });

  it('conta as porções e para onde vão', () => {
    expect(stepLine(step({ fridgePortions: 3, freezerPortions: 1 }))).toBe('4 porções');
    expect(stepLine(step({ phase: 'portion', fridgePortions: 3, freezerPortions: 1 }))).toBe(
      '3 na geladeira · 1 no congelador',
    );
    expect(stepLine(step({ phase: 'store' }))).toBe('Cozinhe.');
  });

  it('resume quando é', () => {
    expect(cookStatus(null, TODAY)).toBe('Sem receitas');
    expect(cookStatus(plan(), TODAY)).toBe('amanhã às 15h');
    expect(cookStatus(plan({ prepDate: '2027-01-03' }), TODAY)).toBe('domingo às 15h');
    expect(cookStatus(plan({ prepDate: '2026-12-27' }), TODAY)).toBe('Marcar o dia');
    expect(cookStatus(plan({ steps: [step({ done: true })] }), TODAY)).toBe('Tudo pronto');
  });

  it('oferece do domingo antes da semana até o sábado, sem perder um domingo já salvo', () => {
    const days = cookDays(MONDAY, '2026-12-27', TODAY);
    expect(days.map((d) => d.letter)).toEqual(['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']);
    expect([days[0]!.key, days[3]!.today, days[2]!.past]).toEqual(['2026-12-27', true, true]);
    expect(cookDays(MONDAY, '2027-01-03', TODAY).at(-1)!.key).toBe('2027-01-03');
  });
});

describe('os lembretes', () => {
  it('deixa de fora os que já passaram e conta o que falta comprar agora', () => {
    const buy = reminder('buy', { kind: 'buy_missing', title: 'Comprar o que falta (9 itens)' });
    const list = [
      reminder('ontem', { remindDate: '2026-12-29' }),
      reminder('feito', { status: 'done' }),
      buy,
    ];
    const rows = reminderRows(list, 2, TODAY);
    expect(rows.map((r) => [r.title, r.detail, r.when, r.open])).toEqual([
      ['Comprar o que falta', '2 itens na lista', 'Hoje às 20h', true],
      ['feito', '', 'Hoje às 20h', false],
    ]);
    expect(reminderStatus(rows, TODAY)).toBe('1 para hoje');
    expect(reminderStatus(rows, '2026-12-29')).toBe('1 marcado');
    expect(reminderStatus(reminderRows(list, 0, TODAY), TODAY)).toBe('Nenhum agora');
  });

  it('só oferece horas que ainda não passaram', () => {
    expect(reminderHours(TODAY, TODAY, 20 * 60 + 10).map((h) => h.label)).toEqual(['21h', '22h']);
    expect(reminderHours('2026-12-31', TODAY, 1300)[0]!.label).toBe('6h');
    expect(reminderDays(TODAY, 1300)[0]!.label).toBe('Hoje');
    expect(reminderDays(TODAY, 22 * 60 + 5)[0]!.label).toBe('Amanhã');
  });
});
