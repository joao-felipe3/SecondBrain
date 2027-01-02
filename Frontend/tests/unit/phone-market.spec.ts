// O Mercado no celular, tocado de ponta a ponta com a API simulada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { shiftDateKey } from '~/features/home/kitchen.types';
import HeroHouseView from '~/features/home/components/HeroHouseView.vue';
import MarketView from '~/features/market/components/MarketView.vue';
import { answer, DAY, meal, MONDAY, planOf, recipe, type Body } from './house-fixtures';

const api = vi.hoisted(() => ({
  fetch: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));
const askConfirm = vi.hoisted(() => vi.fn());
const query = vi.hoisted(() => ({ value: {} as Record<string, string> }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', async (original) => ({
  ...(await original<object>()),
  askConfirm,
}));
vi.mock('vue-router', async (original) => ({
  ...(await original<object>()),
  useRoute: () => ({ query: query.value }),
  useRouter: () => undefined,
}));

const entry = (id: string, name: string, aisle: string, over: Body = {}): Body => ({
  id,
  name,
  quantity: 1,
  unit: 'un',
  aisle,
  neededQuantity: 1,
  pantryDeducted: 0,
  checked: false,
  manual: false,
  recipeTitles: ['Frango com arroz'],
  addedToPantry: false,
  ...over,
});

describe('Mercado no celular', () => {
  let view: VueWrapper;
  let items: Body[];
  let pantry: Body[];
  let ideas: Body[];
  let prep: Body;
  const slots = [meal('dinner', 'Jantar', 1200)];

  const text = (selector: string) =>
    document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const sheet = () => text('.bottom-sheet');
  const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
  async function press(selector: string, words = '') {
    const found = all(selector).find((el) =>
      `${el.textContent} ${el.getAttribute('aria-label')}`.replace(/\s+/g, ' ').includes(words),
    );
    if (!found) throw new Error(`sem "${words}" em ${selector}`);
    if ((found as HTMLButtonElement).disabled) throw new Error(`"${words}" está desligado`);
    found.click();
    await flushPromises();
  }
  async function write(selector: string, value: string, event = 'input') {
    const field = document.querySelector<HTMLInputElement>(selector);
    if (!field) throw new Error(`sem campo ${selector}`);
    field.value = value;
    field.dispatchEvent(new Event(event));
    await flushPromises();
  }
  const submit = async () => {
    document
      .querySelector('.bottom-sheet form')!
      .dispatchEvent(new Event('submit', { cancelable: true }));
    await flushPromises();
  };
  const list = (weekStart = MONDAY) => ({
    id: 'l',
    weekStart,
    generatedAt: `${DAY}T10:00:00Z`,
    totalItems: items.length,
    checkedItems: 0,
    items: items.map((one) => ({ ...one })),
  });
  const weekOf = (url: string) => new URL(url, 'http://x').searchParams.get('weekStart') ?? MONDAY;
  const sent = (method: 'post' | 'patch' | 'remove', part: string) =>
    api[method].mock.calls.filter(([url]) => String(url).includes(part));

  async function open() {
    view = mount(MarketView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: { template: '<a><slot /></a>', props: ['to'] } } },
    });
    await flushPromises();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    resetPhoneLayout();
    vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
    vi.setSystemTime(new Date(`${DAY}T12:15:00`));
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    askConfirm.mockResolvedValue(true);
    query.value = {};
    items = [
      entry('abobora', 'Abóbora', 'produce'),
      entry('maca', 'Maçã', 'produce'),
      entry('frango', 'Peito de frango', 'meat', {
        quantity: 500,
        neededQuantity: 800,
        pantryDeducted: 300,
        unit: 'g',
      }),
    ];
    pantry = [
      {
        id: 'ovos',
        name: 'Ovos',
        quantity: 4,
        unit: 'un',
        aisle: 'dairy',
        status: 'in_stock',
        storageLocation: 'fridge',
        expiresOn: '2026-12-31',
        expiryState: 'expiring_soon',
        daysLeft: 1,
        notes: '',
      },
    ];
    ideas = [
      {
        recipeId: 'r1',
        recipeTitle: 'Frango com arroz',
        matchedIngredients: ['Ovos'],
        prepMinutes: 25,
      },
    ];
    prep = {
      id: 'p',
      weekStart: MONDAY,
      prepDate: '2026-12-27',
      startMinute: 900,
      durationMinutes: 90,
      routineCommitmentId: null,
      steps: [
        {
          id: 'cook',
          order: 1,
          recipeId: 'r1',
          recipeTitle: 'Frango com arroz',
          phase: 'cook',
          instruction: '',
          estimatedMinutes: 25,
          fridgePortions: 2,
          freezerPortions: 2,
          done: false,
        },
      ],
      reminders: [
        {
          id: 'buy',
          kind: 'buy_missing',
          title: 'Comprar o que falta (3 itens)',
          detail: '',
          remindDate: DAY,
          remindMinute: 1080,
          targetDate: '2026-12-31',
          status: 'pending',
        },
      ],
    };
    api.get.mockImplementation(async (url: string) => {
      if (url === '/nutrition/pantry') {
        return { items: pantry, expiringCount: 1, lowCount: 0, suggestedRecipes: ideas };
      }
      if (url.startsWith('/nutrition/shopping-list')) return list(weekOf(url));
      if (url.startsWith('/nutrition/prep-plan')) return { ...prep, weekStart: weekOf(url) };
      if (url.startsWith('/nutrition/meal-plans/week')) return planOf(slots, weekOf(url));
      if (url === '/nutrition/recipes') return [recipe];
      return answer(url, { profile: {}, logs: [], slots, reviews: [], entries: [] });
    });
    api.post.mockImplementation(async (url: string, body: Body) => {
      if (url.endsWith('/shopping-list/items')) {
        items.push(entry('novo', String(body.name), String(body.aisle), { ...body, manual: true }));
      }
      if (url.includes('shopping-list')) return list();
      if (url.endsWith('/reminders')) {
        const extra = { id: 'meu', kind: 'custom', detail: '', status: 'pending', ...body };
        prep = { ...prep, reminders: [...(prep.reminders as Body[]), extra] };
        return prep;
      }
      if (url.endsWith('/reserve-routine')) return (prep = { ...prep, routineCommitmentId: 'c' });
      if (url.includes('prep-plan')) return (prep = { ...prep, ...body });
      return { id: 'x', ...body };
    });
    api.patch.mockImplementation(async (url: string, body: Body) => {
      const id = url.split('/').at(-1)!;
      if (url.includes('shopping-list')) {
        items = items.map((one) => (one.id === id ? { ...one, checked: body.checked } : one));
        return list();
      }
      if (url.includes('/steps/') || url.includes('/reminders/')) {
        const key = url.includes('/steps/') ? 'steps' : 'reminders';
        const rows = prep[key] as Body[];
        return (prep = { ...prep, [key]: rows.map((r) => (r.id === id ? { ...r, ...body } : r)) });
      }
      return planOf(slots);
    });
    api.remove.mockImplementation(async (url: string) => {
      items = items.filter((one) => !url.includes(String(one.id)));
      return url.includes('shopping-list') ? list() : { deleted: true };
    });
  });
  afterEach(() => {
    view?.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('mostra a barraca, o que falta e a situação de cada parte', async () => {
    await open();
    expect(text('.trail-card')).toContain('Compras desta semana');
    expect(text('.trail-card')).toContain('Faltam 3 itens');
    expect(text('.trail-card')).toContain('Comece pela horta: abóbora, maçã');
    expect(all('.stall-crate').map((el) => el.getAttribute('aria-label'))).toEqual([
      'Horta: faltam 2 itens',
      'Açougue: falta 1 item',
      'Laticínios: nada na lista',
      'Mercearia: nada na lista',
      'Padaria: nada na lista',
    ]);
    expect(text('[data-tool="pantry"]')).toContain('1 vence logo');
    expect(text('[data-tool="cook"]')).toContain('Marcar o dia');
    expect(text('[data-tool="reminders"]')).toContain('1 para hoje');
  });

  it('marca dois itens seguidos, um pedido por vez, e só depois encurta a lista', async () => {
    let release = () => {};
    const answerPatch = api.patch.getMockImplementation()!;
    api.patch.mockImplementationOnce(async (url: string, body: Body) => {
      await new Promise<void>((done) => (release = done));
      return answerPatch(url, body);
    });
    await open();
    await press('.stall-crate', 'Açougue');
    await press('.mk-check', 'Abóbora');
    await press('.mk-check', 'Maçã');

    // os dois vistos aparecem na hora, mas o segundo pedido espera o primeiro
    expect(all('.mk-check[aria-checked="true"]')).toHaveLength(2);
    expect(sent('patch', 'shopping-list')).toHaveLength(1);
    release();
    await flushPromises();
    expect(sent('patch', 'shopping-list').map(([url, body]) => [url.split('/').at(-1), body])).toEqual([
      ['abobora', { weekStart: MONDAY, checked: true, sendToPantry: true }],
      ['maca', { weekStart: MONDAY, checked: true, sendToPantry: true }],
    ]);
    expect(all('.mk-check')).toHaveLength(3);

    vi.advanceTimersByTime(2600);
    await flushPromises();
    expect(all('.mk-check')).toHaveLength(1);
    expect(text('.in-cart')).toContain('2 no carrinho');
    await press('.in-cart');
    await press('.bottom-sheet .mk-check', 'Maçã');
    expect(sent('patch', 'maca').at(-1)![1]).toMatchObject({ checked: false, sendToPantry: false });
    expect(text('[data-aisle="produce"]')).toContain('Maçã');
  });

  it('o visto volta atrás e avisa quando o servidor recusa', async () => {
    api.patch.mockRejectedValueOnce(new Error('Sem conexão'));
    await open();
    await press('.trail-go', 'Abrir a lista');
    await press('.mk-check', 'Maçã');
    expect(all('.mk-check[aria-checked="true"]')).toHaveLength(0);
    expect(text('.training-note')).toContain('Sem conexão');
  });

  it('abre o item, tira da lista e põe outro à mão', async () => {
    await open();
    await press('.trail-go', 'Abrir a lista');
    await press('.mk-line', 'Peito de frango');
    expect(sheet()).toContain('800 g');
    expect(sheet()).toContain('300 g');
    await press('.bottom-sheet button', 'Tirar da lista');
    expect(sent('remove', 'frango')).toHaveLength(1);

    await press('.leaf-foot button', '+ Item');
    await write('.bottom-sheet input', 'Café');
    await press('.mk-aisles button', 'Outros');
    await submit();
    expect(sent('post', '/items')[0]![1]).toEqual({
      weekStart: MONDAY,
      name: 'Café',
      quantity: 1,
      unit: 'un',
      aisle: 'other',
    });
    expect(text('[data-aisle="other"]')).toContain('Café');
  });

  it('lembra que não é para mandar à despensa e refaz a lista', async () => {
    await open();
    await press('.trail-go', 'Abrir a lista');
    await press('.leaf-foot button', 'Opções');
    const toggle = document.querySelector<HTMLInputElement>('.bottom-sheet [role="switch"]')!;
    expect(toggle.checked).toBe(true);
    toggle.click();
    await press('.hp-line', 'Refazer');
    expect(sent('post', '/generate')).toHaveLength(1);
    await press('.mk-check', 'Maçã');
    expect(sent('patch', 'maca')[0]![1]).toMatchObject({ sendToPantry: false });
    view.unmount();
    await open();
    await press('.trail-go', 'Abrir a lista');
    await press('.leaf-foot button', 'Opções');
    expect(document.querySelector<HTMLInputElement>('.bottom-sheet [role="switch"]')!.checked).toBe(
      false,
    );
  });

  it('troca de semana, mostra a lista vazia e a monta pelo cardápio', async () => {
    items = [];
    await open();
    expect(text('.trail-card')).toContain('Nada na lista');
    await press('.trail-go', 'Montar pelo cardápio');
    expect(sent('post', 'shopping-list/generate')).toHaveLength(1);
    await press('.stall-crate', 'Horta');
    await press('.tp-nav button', 'Próxima semana');
    expect(text('.tp-nav')).toContain('Semana que vem');
    expect(api.get).toHaveBeenCalledWith(
      `/nutrition/shopping-list?weekStart=${shiftDateKey(MONDAY, 7)}`,
    );
  });

  it('com tudo no carrinho leva ao dia de cozinhar', async () => {
    items = items.map((one) => ({ ...one, checked: true }));
    await open();
    expect(text('.trail-card')).toContain('Tudo no carrinho');
    await press('.trail-go', 'Dia de cozinhar');
    expect(text('.leaf-head')).toContain('Dia de cozinhar');
  });

  it('tenta de novo quando o Mercado não abre', async () => {
    const working = api.get.getMockImplementation()!;
    api.get.mockRejectedValue(new Error('Fora do ar'));
    await open();
    expect(text('.trail-card')).toContain('O Mercado não abriu');
    api.get.mockImplementation(working);
    await press('.trail-go', 'Tentar de novo');
    expect(text('.trail-card')).toContain('Faltam 3 itens');
  });

  it('muda, tira e acrescenta na despensa', async () => {
    await open();
    await press('.index-tile', 'Despensa');
    await press('.mk-line', 'Ovos');
    await press('.seg button', 'Acabando');
    await press('.stepper button', 'Aumentar');
    await submit();
    expect(sent('patch', '/pantry/ovos')[0]![1]).toEqual({
      status: 'low',
      quantity: 5,
      storageLocation: 'fridge',
      expiresOn: '2026-12-31',
    });
    await press('.mk-line', 'Ovos');
    await press('.drop');
    expect(askConfirm).toHaveBeenCalled();
    expect(sent('remove', '/pantry/ovos')).toHaveLength(1);

    await press('.leaf-foot button', '+ Item');
    await write('.bottom-sheet input', 'Arroz');
    await write('.bottom-sheet [inputmode="decimal"]', '2,5');
    await press('.seg button', 'Congelador');
    await submit();
    expect(sent('post', '/nutrition/pantry')[0]![1]).toEqual({
      name: 'Arroz',
      quantity: 2.5,
      unit: 'un',
      aisle: 'pantry',
      storageLocation: 'freezer',
      expiresOn: null,
    });
    await press('.tp-chips button', 'Acabando');
    expect(text('.leaf-scroll')).toContain('Nada acabando.');
  });

  it('põe no cardápio a receita que aproveita o que vence logo', async () => {
    await open();
    await press('.index-tile', 'Despensa');
    await press('.hp-line', 'Aproveita ovos');
    await press('.bottom-sheet .hp-meal', 'Frango com arroz');
    await press('.bottom-sheet .hp-meal', 'Jantar');
    expect(sent('patch', '/meal-plans/')[0]![1]).toMatchObject({ recipeId: 'r1', status: 'planned' });
    expect(text('.training-note')).toContain('Frango com arroz está no cardápio');
  });

  it('marca o dia, reserva na rotina e risca os passos', async () => {
    await open();
    await press('.index-tile', 'Cozinhar');
    expect(text('.when')).toContain('o dia já passou');
    await press('.when button', 'Mudar');
    await press('.bottom-sheet .tp-days button', 'Quinta');
    await write('.bottom-sheet input[type="time"]', '18:30');
    await press('.bottom-sheet button', 'Guardar');
    const payload = {
      weekStart: MONDAY,
      prepDate: '2026-12-31',
      startMinute: 1110,
      durationMinutes: 90,
    };
    expect(sent('post', 'prep-plan').map(([url, body]) => [url.split('/').at(-1), body])).toEqual([
      ['generate', payload],
      ['reserve-routine', payload],
    ]);
    expect(text('.when')).toContain('Amanhã, às 18h30');
    expect(text('.when')).toContain('já na sua rotina');

    await press('.mk-check', 'Cozinhar: Frango com arroz');
    expect(sent('patch', '/steps/cook')[0]![1]).toMatchObject({ done: true });
    expect(text('.leaf-head')).toContain('1 de 1 passos');

    // com a hora reservada, refazer não muda a duração
    await press('.leaf-foot button', 'Refazer');
    expect(sent('post', '/generate').at(-1)![1]).toEqual({ weekStart: MONDAY, durationMinutes: 90 });
  });

  it('resolve e cria lembretes com a hora escolhida', async () => {
    await open();
    await press('.index-tile', 'Lembretes');
    expect(sheet()).toContain('Hoje às 18h · 3 itens na lista');
    await press('.bottom-sheet button', 'Feito');
    expect(sent('patch', '/reminders/buy')[0]![1]).toMatchObject({ status: 'done' });
    await press('.bottom-sheet button', 'Reabrir');
    await press('.bottom-sheet button', 'Dispensar');
    expect(sent('patch', '/reminders/buy').at(-1)![1]).toMatchObject({ status: 'dismissed' });

    await write('.bottom-sheet .lf-input', 'Descongelar o peixe');
    const [, hour] = all('.bottom-sheet select') as HTMLSelectElement[];
    hour!.value = '1140';
    hour!.dispatchEvent(new Event('change'));
    await submit();
    expect(sent('post', '/reminders')[0]![1]).toEqual({
      weekStart: MONDAY,
      title: 'Descongelar o peixe',
      remindDate: DAY,
      remindMinute: 1140,
    });
    expect(sheet()).toContain('Hoje às 19h');
  });

  it('a Casa abre direto no Cardápio quando o Mercado pede', async () => {
    query.value = { tool: 'plan' };
    view = mount(HeroHouseView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: { template: '<a><slot /></a>', props: ['to'] } } },
    });
    await flushPromises();
    expect(text('.leaf-head')).toContain('Cardápio');
  });
});
