import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import HeroHouseView from '~/features/home/components/HeroHouseView.vue';
import {
  shiftDateKey,
  todayDateKeyLocal,
  todayMondayKey,
  type HealthProfile,
  type MealPlanSlot,
  type NutritionRecipe,
  type WeeklyMealPlan,
} from '~/features/home/kitchen.types';
import { clashes, currentSlot, fittingRecipes, plateTone, whenText } from '~/features/home/phoneKitchen';

const api = vi.hoisted(() => ({
  fetch: vi.fn(),
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
}));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => api }));

const DAY = '2026-12-30';
const slot = (over: Partial<MealPlanSlot> = {}): MealPlanSlot => ({
  id: `${DAY}:lunch`,
  date: DAY,
  dayOfWeek: 3,
  slotKey: 'lunch',
  label: 'Almoço',
  plannedMinute: 750,
  location: 'work',
  availableMinutes: 30,
  canReheat: true,
  routineHint: null,
  recipeId: 'r1',
  mealTitle: 'Frango com arroz',
  servings: 1,
  planBRecipeId: null,
  planBTitle: 'Sanduíche natural',
  activeChoice: 'primary',
  status: 'planned',
  notes: '',
  warnings: [],
  ...over,
});
const DAY_SLOTS = [
  slot({
    id: `${DAY}:breakfast`,
    slotKey: 'breakfast',
    label: 'Café da manhã',
    plannedMinute: 450,
    status: 'done',
  }),
  slot(),
  slot({
    id: `${DAY}:dinner`,
    slotKey: 'dinner',
    label: 'Jantar',
    plannedMinute: 1200,
    location: 'home',
    recipeId: null,
    mealTitle: '',
    planBTitle: '',
  }),
];
const recipe = (over: Partial<NutritionRecipe> = {}): NutritionRecipe => ({
  id: 'r1',
  title: 'Frango com arroz',
  description: '',
  mealTypes: ['lunch', 'dinner'],
  ingredients: [{ name: 'Peito de frango', quantity: 0.5, unit: 'kg', aisle: 'meat' }],
  servings: 2,
  prepMinutes: 25,
  estimatedCostBrl: null,
  shelfLifeDays: 3,
  freezerDays: null,
  canFreeze: false,
  portable: true,
  needsReheat: true,
  isPlanB: false,
  tags: [],
  instructions: 'Grelhe o frango.',
  archived: false,
  ...over,
});
const profile = { allergies: ['camarão'], restrictions: [], dislikes: [] } as unknown as HealthProfile;

describe('regras da Casa no celular', () => {
  it('a refeição da vez segue o relógio, e no fim do dia sobra a que ficou em aberto', () => {
    expect(currentSlot(DAY_SLOTS, 420)?.slotKey).toBe('lunch');
    expect(currentSlot(DAY_SLOTS, 750 + 120)?.slotKey).toBe('lunch');
    expect(currentSlot(DAY_SLOTS, 750 + 121)?.slotKey).toBe('dinner');
    expect(currentSlot(DAY_SLOTS, 1430)?.slotKey).toBe('dinner');
    expect(currentSlot([slot({ status: 'done' })], 750)).toBeNull();
  });

  it('diz quando é a refeição', () => {
    expect(whenText(slot(), 735)).toBe('Almoço, daqui a 15 min');
    expect(whenText(slot(), 755)).toBe('Almoço, agora');
    expect(whenText(slot(), 600)).toBe('Almoço, às 12h30');
    expect(whenText(slot(), 800)).toBe('Almoço, às 12h30');
  });

  it('o prato mostra a situação, também com o Plano B', () => {
    expect(DAY_SLOTS.map(plateTone)).toEqual(['done', 'planned', 'empty']);
    expect(plateTone(slot({ mealTitle: '', activeChoice: 'planB' }))).toBe('planned');
    expect(plateTone(slot({ status: 'skipped' }))).toBe('skipped');
  });

  it('só sugere receita que cabe no tempo, no lugar e no que a pessoa come', () => {
    const dinner = DAY_SLOTS[2]!;
    const all = [
      recipe({ id: 'lento', prepMinutes: 90 }),
      recipe({ id: 'ok' }),
      recipe({ id: 'rapida', prepMinutes: 10 }),
      recipe({ id: 'cafe', mealTypes: ['breakfast'] }),
      recipe({ id: 'alergia', title: 'Arroz com Camarão' }),
      recipe({ id: 'guardada', archived: true }),
    ];
    expect(fittingRecipes(all, dinner, profile).map((r) => r.id)).toEqual(['rapida', 'ok']);
    expect(clashes(all[4]!, profile)).toEqual(['camarão']);
    // fora de casa o preparo não conta, mas a receita precisa viajar e, sem micro-ondas, não pode esquentar
    const away = slot({ canReheat: false });
    expect(
      fittingRecipes(
        [recipe(), recipe({ id: 'fria', needsReheat: false }), recipe({ id: 'fixa', portable: false })],
        away,
        null,
      ).map((r) => r.id),
    ).toEqual(['fria']);
  });
});

describe('Casa no celular', () => {
  let view: VueWrapper;
  let slots: MealPlanSlot[];
  let logs: Array<Record<string, unknown>>;
  const plan = (weekStart = '2026-12-28'): WeeklyMealPlan => ({
    id: 'p',
    weekStart,
    weekEnd: shiftDateKey(weekStart, 6),
    persisted: true,
    isTemplate: false,
    templateName: null,
    notes: '',
    routineSyncedAt: null,
    slots: weekStart === '2026-12-28' ? slots : [],
  });
  const text = (selector: string) =>
    document.querySelector(selector)?.textContent?.replace(/\s+/g, ' ') ?? '';
  async function press(name: string) {
    const found = [...document.body.querySelectorAll('button')].filter(
      (el) =>
        el.getAttribute('aria-label') === name || el.textContent?.replace(/\s+/g, ' ').trim() === name,
    );
    if (!found.length) throw new Error(`sem botão "${name}"`);
    found.at(-1)!.click();
    await flushPromises();
  }
  const patchSlot = (body: Partial<MealPlanSlot>, id: string) => {
    slots = slots.map((item) => (item.id === id ? { ...item, ...body } : item));
    return plan();
  };

  async function open(hour = '12:15', vault: Record<string, unknown> = {}) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${DAY}T${hour}:00`));
    expect([todayDateKeyLocal(), todayMondayKey()]).toEqual([DAY, '2026-12-28']);
    api.get.mockImplementation(async (url: string) => {
      if (url === '/nutrition/profile')
        return { ...profile, defaultMealSlots: [], equipment: [], trainingDays: [] };
      if (url === '/nutrition/recipes') return [recipe()];
      if (url.startsWith('/nutrition/meal-plans/week')) return plan(url.split('weekStart=')[1]);
      if (url.startsWith('/nutrition/logs')) return [...logs];
      if (url === '/relationships/vault/status') return vault;
      if (url === '/nutrition/meal-plans/templates') return [];
      return null;
    });
    view = mount(HeroHouseView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } } },
    });
    await flushPromises();
  }

  beforeEach(() => {
    vi.clearAllMocks();
    resetPhoneLayout();
    slots = DAY_SLOTS.map((item) => ({ ...item }));
    logs = [];
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
    );
    api.post.mockImplementation(async (url: string, body: Record<string, unknown>) => {
      if (url.endsWith('/toggle-plan-b')) return patchSlot({ activeChoice: 'planB' }, `${DAY}:lunch`);
      patchSlot({ status: 'done' }, String(body.slotId));
      const log = { id: 'log1', date: DAY, title: body.overrideTitle ?? 'Frango com arroz', ...body };
      logs = [log];
      return log;
    });
    api.patch.mockImplementation(async (url: string, body: Record<string, unknown>) => {
      if (url.startsWith('/nutrition/logs')) {
        logs = [{ ...logs[0], ...body }];
        return logs[0];
      }
      return patchSlot(body, decodeURIComponent(url.split('/').at(-1)!));
    });
    api.remove.mockImplementation(async () => {
      logs = [];
      return { deleted: true };
    });
  });
  afterEach(() => {
    view?.unmount();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    resetPhoneLayout();
  });

  it('abre na refeição da vez e registra com um toque', async () => {
    await open();
    expect(text('.trail-card')).toContain('Almoço, daqui a 15 min');
    expect(text('.trail-card')).toContain('no trabalho 30 min dá para esquentar');
    expect(text('.trail-card')).toContain('Plano B: Sanduíche natural');
    expect(text('.index-grid')).toContain('2 de 3 pratos');

    await press('Comi');
    expect(api.post).toHaveBeenCalledWith('/nutrition/logs/from-slot', {
      slotId: `${DAY}:lunch`,
      weekStart: '2026-12-28',
      portionMultiplier: 1,
    });
    expect(text('.trail-card')).toContain('Jantar, às 20hNada escolhido ainda');
    expect(text('.index-grid')).toContain('1 registro hoje');
    expect(text('.training-note')).toContain('registrada');
  });

  it('troca pelo Plano B no próprio cartão', async () => {
    await open();
    await press('Plano B');
    expect(text('.trail-card .trail-title')).toBe('Sanduíche natural');
    expect(text('.trail-card')).toContain('No lugar de Frango com arroz');
    expect(text('.trail-card')).toContain('Voltar ao plano');
  });

  it('a folha registra meia porção, acerta depois e desfaz', async () => {
    await open();
    await press('Almoço às 12h30: Frango com arroz');
    expect(text('.bottom-sheet')).toContain('25 min · rende 2 porções');
    await press('Receita');
    expect(text('.bottom-sheet')).toContain('Peito de frango, 0,5 kg');
    await press('Voltar');
    await press('Metade');
    await press('Comi');
    expect(api.post.mock.calls[0]![1]).toMatchObject({ portionMultiplier: 0.5 });
    expect(document.querySelector('.bottom-sheet')).toBeNull();

    await press('Almoço às 12h30: Frango com arroz, já comi');
    expect(text('.portions [aria-pressed="true"]')).toContain('Metade');
    await press('Uma porção');
    expect(api.patch).toHaveBeenCalledWith('/nutrition/logs/log1', { portionMultiplier: 1 });
    await press('Desfazer registro');
    expect(api.remove).toHaveBeenCalledWith('/nutrition/logs/log1');
    expect(text('.trail-card')).toContain('Almoço, daqui a 15 min');
  });

  it('registra outra coisa com o que foi escrito, e mostra a falha na própria folha', async () => {
    await open();
    await press('Almoço às 12h30: Frango com arroz');
    await press('Comi outra coisa');
    const area = document.querySelector('textarea')!;
    area.value = ' 2 ovos ';
    area.dispatchEvent(new Event('input'));
    await flushPromises();
    api.post.mockRejectedValueOnce(new Error('sem internet'));
    await press('Registrar almoço');
    expect(text('.bottom-sheet')).toContain('sem internet');
    await press('Registrar almoço');
    expect(api.post.mock.lastCall![1]).toMatchObject({ overrideTitle: '2 ovos' });
    expect(document.querySelector('.bottom-sheet')).toBeNull();
  });

  it('escolhe o prato que falta pela receita ou por um nome', async () => {
    await open('19:00');
    await press('Escolher');
    expect(text('.bottom-sheet')).toContain('Em casa, com 30 min');
    document.querySelector<HTMLButtonElement>('.picks button')!.click();
    await flushPromises();
    expect(api.patch.mock.lastCall![1]).toMatchObject({ recipeId: 'r1', activeChoice: 'primary' });
    expect(text('.trail-card .trail-title')).toBe('Frango com arroz');

    await press('Mudar');
    const input = document.querySelector<HTMLInputElement>('.bottom-sheet input')!;
    input.value = 'Sopa';
    input.dispatchEvent(new Event('input'));
    await flushPromises();
    await press('Usar “Sopa”');
    expect(api.patch.mock.lastCall![1]).toMatchObject({ recipeId: null, mealTitle: 'Sopa' });
  });

  it('abre uma página, e a volta é sempre para hoje', async () => {
    await open();
    await view.get("[data-tool='plan']").trigger('click');
    await flushPromises();
    expect(view.find('.training-hall').exists()).toBe(false);
    expect(view.get('.house-back h1').text()).toBe('Cardápio');
    expect(view.find('.kitchen-tabs').exists()).toBe(false);
    api.get.mockClear();
    const next = view
      .findAll('button')
      .find((b) => /Próxima semana|→|Próxima/.test(b.text() + b.attributes('aria-label')))!;
    await next.trigger('click');
    await flushPromises();
    await press('Voltar à Casa');
    expect(api.get.mock.calls.map(([url]) => url)).toContain(
      '/nutrition/meal-plans/week?weekStart=2026-12-28',
    );
    expect(text('.trail-card')).toContain('Frango com arroz');
  });

  it('esconde o Quarto pausado e avisa quando a Cozinha não abre', async () => {
    await open('12:15', { paused: true });
    expect(view.find('.training-hall [data-room-wing]').exists()).toBe(false);
    view.unmount();

    await open();
    expect(view.find('.training-hall [data-room-wing]').exists()).toBe(true);
    view.unmount();

    const ok = api.get.getMockImplementation()!;
    api.get.mockImplementation(async () => {
      throw new Error('fora do ar');
    });
    view = mount(HeroHouseView, {
      attachTo: document.body,
      global: { stubs: { NuxtLink: true } },
    });
    await flushPromises();
    expect(text('.trail-card')).toContain('A Cozinha não abriu');
    api.get.mockImplementation(ok);
    await press('Tentar de novo');
    expect(text('.trail-card')).toContain('Frango com arroz');
  });
});
