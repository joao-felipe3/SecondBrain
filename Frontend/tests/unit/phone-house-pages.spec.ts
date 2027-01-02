// As cinco páginas da Casa no celular, tocadas de ponta a ponta com a API simulada.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import HeroHouseView from '~/features/home/components/HeroHouseView.vue';
import type { MealPlanSlot } from '~/features/home/kitchen.types';
import { answer, DAY, kcalOnly, meal, MONDAY, planOf, recipe, type Body } from './house-fixtures';

const api = vi.hoisted(() => ({
  fetch: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));
const askConfirm = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));
vi.mock('~/composables/ui/useConfirm', async (original) => ({
  ...(await original<object>()),
  askConfirm,
}));

describe('páginas da Casa no celular', () => {
  let view: VueWrapper;
  let slots: MealPlanSlot[];
  let logs: Body[];
  let profile: Body;
  let reviews: Body[];
  let entries: Body[];

  const text = (selector: string) =>
    document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  const sheet = () => document.querySelector('.bottom-sheet');
  const buttons = (name: string) =>
    [...document.body.querySelectorAll('button')].filter(
      (el) =>
        el.getAttribute('aria-label') === name || el.textContent?.replace(/\s+/g, ' ').trim() === name,
    );
  async function press(name: string) {
    const found = buttons(name).at(-1);
    if (!found) throw new Error(`sem botão "${name}"`);
    if (found.disabled) throw new Error(`botão desligado "${name}"`);
    found.click();
    await flushPromises();
  }
  async function pressRow(selector: string, words: string) {
    const found = [...document.querySelectorAll<HTMLElement>(selector)].find((el) =>
      el.textContent!.includes(words),
    );
    if (!found) throw new Error(`sem linha "${words}"`);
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
  /** o campo pelo nome escrito em cima dele */
  const labelled = async (name: string, value: string) => {
    const label = [...document.querySelectorAll('.bottom-sheet label')].find((el) =>
      el.textContent!.trim().startsWith(name),
    )!;
    const field = label.querySelector<HTMLInputElement>('input, textarea')!;
    field.value = value;
    field.dispatchEvent(new Event('input'));
    await flushPromises();
  };
  const plan = (weekStart = MONDAY) => planOf(slots, weekStart);

  async function open(tool: string) {
    view = mount(HeroHouseView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } } },
    });
    await flushPromises();
    if (tool === 'profile') await pressRow('.training-hall button', 'Perfil');
    else await pressRow(`[data-tool='${tool}']`, '');
  }

  beforeEach(() => {
    vi.clearAllMocks();
    resetPhoneLayout();
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DAY}T12:15:00`));
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    askConfirm.mockResolvedValue(true);
    slots = [
      meal('lunch', 'Almoço', 750, { mealTitle: 'Frango com arroz', recipeId: 'r1' }),
      meal('dinner', 'Jantar', 1200),
    ];
    logs = [];
    reviews = [];
    entries = [];
    profile = {
      goal: 'maintain',
      goalNote: '',
      allergies: ['camarão'],
      restrictions: [],
      dislikes: [],
      equipment: [],
      trainingDays: [1, 3],
      defaultMealSlots: [],
      numberlessMode: false,
      privacy: { allowHealthAi: false },
      measurementRemindersEnabled: false,
      nutritionTargets: null,
    };
    api.get.mockImplementation(async (url: string) =>
      answer(url, { profile, logs, slots, reviews, entries }),
    );
    api.post.mockImplementation(async (url: string, body: Body) => {
      if (url === '/nutrition/logs') {
        const log = { id: 'solto', date: DAY, slotId: null, portionMultiplier: 1, ...body };
        logs.push({ ...log, totals: kcalOnly(61) });
        return logs.at(-1);
      }
      if (url === '/nutrition/recipes') return { ...recipe, ...body, id: 'nova' };
      if (url.startsWith('/training/')) return { date: DAY, recorded: true, message: 'Descanso feito' };
      if (url.startsWith('/nutrition/meal-plans')) return plan();
      return { id: 'x', ...body };
    });
    api.patch.mockImplementation(async (url: string, body: Body) => {
      if (url.startsWith('/nutrition/recipes')) return { ...recipe, ...body };
      const id = decodeURIComponent(url.split('/').at(-1)!);
      slots = slots.map((item) => (item.id === id ? { ...item, ...body } : item));
      return plan();
    });
    api.fetch.mockImplementation(async (url: string, options: { body: Body }) => {
      if (url === '/nutrition/profile') return (profile = { ...profile, ...options.body });
      return {
        id: 'rev',
        weekStart: url.split('/').at(-1),
        completedAt: '2026-12-30T12:00:00Z',
        ...options.body,
      };
    });
    api.remove.mockResolvedValue({ deleted: true });
  });
  afterEach(() => {
    view?.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetPhoneLayout();
  });

  it('Cardápio: um prato abre a refeição, o dia mostra os nomes e os ajustes guardam hora e Plano B', async () => {
    await open('plan');
    expect(document.querySelectorAll('.week-row')).toHaveLength(8);
    await pressRow('.is-today .week-day', 'Hoje');
    expect(text('.bottom-sheet')).toContain('Hoje, quarta 30');
    await pressRow('.bottom-sheet .hp-meal', 'Frango com arroz');
    await press('Ajustes');
    await write(".bottom-sheet [type='time']", '13:10');
    await labelled('Plano B', 'Sanduíche');
    await press('Guardar');
    expect(api.patch.mock.lastCall![1]).toMatchObject({
      weekStart: MONDAY,
      plannedMinute: 790,
      planBTitle: 'Sanduíche',
      planBRecipeId: null,
      status: 'planned',
    });
    await press('Jantar: escolher o prato');
    expect(text('.bottom-sheet')).toContain('Jantar de hoje');
  });

  it('Cardápio: repetir pergunta antes de trocar os pratos, e um cardápio salvo entra na semana', async () => {
    await open('plan');
    askConfirm.mockResolvedValueOnce(false);
    await press('Repetir a anterior');
    expect(api.post).not.toHaveBeenCalled();
    await press('Repetir a anterior');
    expect(askConfirm).toHaveBeenCalledTimes(2);
    expect(api.post).toHaveBeenCalledTimes(1);

    await press('Mais opções');
    expect(text('.bottom-sheet')).toContain('19 pratos · 1 Plano B');
    await press('Usar');
    expect(api.post).toHaveBeenCalledTimes(2);
    expect(sheet()).toBeNull();
    await press('Mais opções');
    await press('Excluir Escritório');
    expect(api.remove).toHaveBeenCalledTimes(1);
  });

  it('O que comi: registra a medida da tabela e as gramas exatas, e exclui', async () => {
    await open('intake');
    expect(text('.academy-leaf')).toContain('520 de 2.000');
    await press('+ Registrar alimento');
    await press('Registrar 1 concha de Feijão carioca');
    expect(api.post.mock.lastCall![1]).toMatchObject({
      title: 'Feijão carioca',
      items: [{ grams: 80, unitLabel: '1 concha' }],
    });
    await press('Gramas de Feijão carioca');
    await press('Registrar');
    expect((api.post.mock.lastCall![1] as { items: Body[] }).items[0]).toMatchObject({
      grams: 80,
      unitLabel: '80 g',
    });
    await press('Fechar');
    logs = logs.slice(0, 1);
    await pressRow('.hp-meal', 'Feijão carioca');
    await press('Excluir registro');
    expect(api.remove).toHaveBeenCalledWith('/nutrition/logs/solto');
    expect(sheet()).toBeNull();
  });

  it('O que comi: o produto que não está na base é preenchido à mão', async () => {
    await open('intake');
    await press('+ Registrar alimento');
    await press('Código');
    await write("[aria-label='Número do código de barras']", '7891000');
    await press('Procurar');
    expect(buttons('Registrar').at(-1)!.disabled).toBe(true);
    await labelled('Nome do produto', 'Biscoito');
    await labelled('Calorias', '450,5');
    await labelled('Comi (g)', '30');
    await press('Registrar');
    expect(api.post.mock.lastCall![1]).toMatchObject({ title: 'Biscoito', items: [{ grams: 30 }] });
    expect(
      (api.post.mock.lastCall![1] as { items: Array<{ macros: Body }> }).items[0]!.macros.kcal,
    ).toBeCloseTo(135, 0);
  });

  it('O que comi: o dia anterior busca os registros dele, e o futuro não abre', async () => {
    await open('intake');
    expect(buttons('Próximo dia')[0]!.disabled).toBe(true);
    await press('Dia anterior');
    expect(text('.tp-nav')).toContain('Ontem, terça 29');
    expect(api.get.mock.calls.map(([url]) => url)).toContain('/nutrition/logs?date=2026-12-29');
  });

  it('Receitas: escreve uma nova, e o ingrediente ainda no campo também conta', async () => {
    await open('recipes');
    await press('+ Nova receita');
    await labelled('Nome do prato', ' Sopa ');
    await press('Ingredientes');
    await write("[aria-label='Ingrediente']", 'Abóbora');
    await labelled('Quantidade', '0,5');
    await labelled('Medida', 'kg');
    await labelled('Preparo', 'Cozinhe');
    api.post.mockRejectedValueOnce(new Error('sem internet'));
    await press('Guardar receita');
    expect(text('.bottom-sheet')).toContain('sem internet');
    await press('Guardar receita');
    expect(api.post.mock.lastCall![1]).toMatchObject({
      title: 'Sopa',
      instructions: 'Cozinhe',
      freezerDays: null,
      ingredients: [{ name: 'Abóbora', quantity: 0.5, unit: 'kg', aisle: 'produce' }],
    });
    expect((api.post.mock.lastCall![1] as { ingredients: Body[] }).ingredients).toHaveLength(1);
    expect(sheet()).toBeNull();
  });

  it('Receitas: editar começa do que já estava guardado', async () => {
    await open('recipes');
    await pressRow('.hp-meal', 'Frango com arroz');
    await press('Editar');
    await press('Ingredientes');
    await press('Mudar Peito de frango');
    await labelled('Quantidade', '400');
    await press('Guardar receita');
    expect(api.patch.mock.lastCall![1]).toMatchObject({
      prepMinutes: 25,
      shelfLifeDays: 3,
      estimatedCostBrl: 18,
      instructions: 'Grelhe o frango.',
      ingredients: [{ name: 'Peito de frango', quantity: 400, unit: 'g', aisle: 'meat' }],
    });
  });

  it('Receitas: põe o prato num dia da semana que vem', async () => {
    await open('recipes');
    await pressRow('.hp-meal', 'Frango com arroz');
    await press('Pôr no cardápio');
    await press('Semana que vem');
    await pressRow('.bottom-sheet .hp-meal', 'Jantar');
    expect(api.patch.mock.lastCall![0]).toContain(encodeURIComponent('2027-01-04:dinner'));
    expect(api.patch.mock.lastCall![1]).toMatchObject({
      weekStart: '2027-01-04',
      recipeId: 'r1',
      mealTitle: 'Frango com arroz',
    });
    expect(text('.training-note')).toContain('está no cardápio');
  });

  it('Revisão: guarda a da semana, e buscar de novo não apaga o que está escrito', async () => {
    await open('review');
    await press('Comprar');
    await write('.form textarea', 'Marmitas');
    const areas = document.querySelectorAll<HTMLTextAreaElement>('.form textarea');
    areas[1]!.value = 'Comprar no sábado';
    areas[1]!.dispatchEvent(new Event('input'));
    await flushPromises();

    // ajustar a comida do treino busca a revisão outra vez
    await pressRow('.hp-line', 'Comida e treino');
    await press('Ajustar a comida: Força');
    expect(text('.bottom-sheet')).toContain('Jantar de hoje');
    await press('Fechar');
    await press('Fechar');
    expect(document.querySelectorAll<HTMLTextAreaElement>('.form textarea')[1]!.value).toBe(
      'Comprar no sábado',
    );

    await press('Guardar revisão');
    expect(api.fetch).toHaveBeenCalledWith(`/nutrition/weekly-reviews/${MONDAY}`, {
      method: 'PUT',
      body: { blockers: ['shopping'], whatWorked: 'Marmitas', oneAdjustment: 'Comprar no sábado' },
    });
    expect(buttons('Guardar mudanças')).toHaveLength(1);
  });

  it('Revisão: marca o descanso, recusa medida impossível e abre a semana passada', async () => {
    await open('review');
    await pressRow('.hp-line', 'Comida e treino');
    await press('Descansei');
    expect(sheet()).toBeNull();

    await pressRow('.hp-line', 'Medidas');
    await labelled('Peso', '7');
    expect(text('.bottom-sheet')).toContain('O peso fica entre 20 e 350 kg.');
    expect(buttons('Registrar').at(-1)!.disabled).toBe(true);
    await labelled('Peso', '74,2');
    await press('Registrar');
    expect(api.post.mock.lastCall).toEqual([
      '/nutrition/measurements',
      { date: DAY, weightKg: 74.2, waistCm: null, notes: '' },
    ]);
    await press('Fechar');

    await pressRow('.hp-line', 'Ajustes anteriores');
    await press('Revisar a semana passada');
    expect(text('.academy-leaf')).toContain('Revisão');
    expect(document.body.textContent).toContain('Semana de 21/12 a 27/12');
  });

  it('Perfil: dias, listas e metas guardam só o que mudou', async () => {
    await open('profile');
    await press('Domingo');
    expect(api.fetch.mock.lastCall![1].body).toEqual({ trainingDays: [0, 1, 3] });

    await pressRow('.hp-facts button', 'Alergias');
    await press('Tirar camarão');
    await write('.bottom-sheet .adder input', 'amendoim');
    await press('Guardar');
    expect(api.fetch.mock.lastCall![1].body).toEqual({ allergies: ['amendoim'] });

    await pressRow('.hp-line', 'Metas em faixas');
    await write("[aria-label='Calorias, no mínimo']", '3000', 'change');
    await write("[aria-label='Calorias, no máximo']", '2500', 'change');
    expect(text('.bottom-sheet')).toContain('o mínimo está maior que o máximo');
    await write("[aria-label='Calorias, no mínimo']", '2200', 'change');
    await press('Guardar');
    expect(api.fetch.mock.lastCall![1].body).toMatchObject({
      nutritionTargets: {
        defaultRanges: { kcal: { min: 2200, max: 2500 } },
        useTrainingDayTargets: false,
      },
    });
    expect(text('.hp-line')).toContain('2.200 a 2.500 kcal');
  });

  it('Perfil: a chave volta quando não guardou, e apagar tudo só com o sim', async () => {
    await open('profile');
    const box = document.querySelector<HTMLInputElement>('[role=switch]')!;
    api.fetch.mockRejectedValueOnce(new Error('sem internet'));
    box.click();
    await flushPromises();
    expect(box.checked).toBe(false);
    expect(text('.training-note')).toContain('sem internet');

    askConfirm.mockResolvedValueOnce(false);
    await press('Apagar tudo');
    expect(api.remove).not.toHaveBeenCalled();
    await press('Apagar tudo');
    expect(api.remove).toHaveBeenCalledTimes(1);
  });

  it('modo sem números: somem barras, calorias, custo, metas e medidas', async () => {
    profile.numberlessMode = true;
    logs = [
      {
        id: 'a',
        date: DAY,
        slotId: null,
        title: 'Pão',
        portionMultiplier: 1,
        items: [],
        totals: kcalOnly(150),
      },
    ];
    for (const tool of ['intake', 'recipes', 'review', 'profile']) {
      await open(tool);
      if (tool === 'recipes') {
        await pressRow('.hp-meal', 'Frango com arroz');
        expect(text('.bottom-sheet')).not.toContain('R$');
      }
      const page = document.body.textContent!.replace('Esconde calorias, peso e custo', '');
      expect(page, tool).not.toMatch(/kcal|Calorias|Metas em faixas|Medidas/);
      view.unmount();
    }
  });
});
