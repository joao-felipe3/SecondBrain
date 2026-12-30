import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HeroHouseView from '~/features/home/components/HeroHouseView.vue';
import type {
  HealthProfile,
  MealPlanTemplateSummary,
  NutritionRecipe,
  WeeklyMealPlan,
} from '~/features/home/kitchen.types';

const apiFetch = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
  patch: vi.fn(),
  remove: vi.fn(),
  fetch: vi.fn(),
}));

vi.mock('~/composables/useApiFetch', () => ({
  useApiFetch: () => apiFetch,
}));

const stubs = {
  NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] },
};

const sampleProfile = (overrides: Partial<HealthProfile> = {}): HealthProfile => ({
  id: 'p1',
  goal: 'maintain',
  goalNote: 'Manter almoço pronto na semana',
  allergies: ['amendoim'],
  restrictions: [],
  dislikes: ['coentro'],
  equipment: ['halteres'],
  trainingDays: [1, 3, 5],
  defaultMealSlots: [],
  privacy: { allowHealthAi: false },
  numberlessMode: false,
  ...overrides,
});

const sampleRecipe: NutritionRecipe = {
  id: 'r1',
  title: 'Frango com arroz e brócolis',
  description: '',
  mealTypes: ['lunch'],
  ingredients: [{ name: 'Peito de frango', quantity: 500, unit: 'g', aisle: 'meat' }],
  servings: 4,
  prepMinutes: 35,
  estimatedCostBrl: 28.5,
  shelfLifeDays: 4,
  freezerDays: 60,
  canFreeze: true,
  portable: true,
  needsReheat: true,
  isPlanB: false,
  tags: [],
  instructions: '',
  archived: false,
};

const sampleWeekPlan = (activeChoice: 'primary' | 'planB' = 'primary'): WeeklyMealPlan => ({
  id: 'plan-1',
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  persisted: true,
  isTemplate: false,
  templateName: null,
  notes: '',
  routineSyncedAt: '2026-12-30T00:00:00.000Z',
  slots: [
    {
      id: '2026-12-28_lunch',
      date: '2026-12-28',
      dayOfWeek: 1,
      slotKey: 'lunch',
      label: 'Almoço',
      plannedMinute: 750,
      location: 'work',
      availableMinutes: 45,
      canReheat: false,
      routineHint: 'Bloco "Almoço" (45 min)',
      recipeId: 'r1',
      mealTitle: 'Frango com arroz e brócolis',
      servings: 1,
      planBRecipeId: null,
      planBTitle: 'Sanduíche natural + iogurte',
      activeChoice,
      status: 'planned',
      notes: '',
      warnings: [
        {
          code: 'needs_reheat',
          message: 'Esta refeição precisa esquentar, mas o horário está marcado sem micro-ondas.',
        },
      ],
    },
  ],
});

describe('Casa do Herói — Cozinha (Fase 19 Fatia 1)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/nutrition/profile') return Promise.resolve(sampleProfile());
      if (url === '/nutrition/recipes') return Promise.resolve([sampleRecipe]);
      if (url.startsWith('/nutrition/meal-plans/week')) return Promise.resolve(sampleWeekPlan());
      if (url === '/nutrition/meal-plans/templates') {
        return Promise.resolve<MealPlanTemplateSummary[]>([]);
      }
      if (url === '/nutrition/export') return Promise.resolve({ domain: 'nutrition' });
      return Promise.resolve(null);
    });
    apiFetch.post.mockImplementation((url: string) => {
      if (url.includes('/toggle-plan-b')) return Promise.resolve(sampleWeekPlan('planB'));
      return Promise.resolve(sampleWeekPlan());
    });
  });

  it('mostra o cardápio sobre a Rotina Invisível e troca para o Plano B com 1 toque', async () => {
    const wrapper = mount(HeroHouseView, { global: { stubs } });
    await flushPromises();

    expect(wrapper.text()).toContain('Casa do Herói · Cozinha');
    expect(wrapper.text()).toContain('Trabalho / Aula');
    expect(wrapper.text()).toContain('Sem esquentar');
    expect(wrapper.text()).toContain('Bloco "Almoço" (45 min)');
    expect(wrapper.text()).toContain('Frango com arroz e brócolis');

    await wrapper.get('[data-action="toggle-plan-b"]').trigger('click');
    await flushPromises();

    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/meal-plans/week/slots/2026-12-28_lunch/toggle-plan-b',
      { weekStart: '2026-12-28' },
    );
    expect(wrapper.text()).toContain('Plano B ativo');
    expect(wrapper.text()).toContain('Sanduíche natural + iogurte');
    wrapper.unmount();
  });

  it('respeita modo sem números nas receitas e mantém IA desligada por padrão na privacidade', async () => {
    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/nutrition/profile') return Promise.resolve(sampleProfile({ numberlessMode: true }));
      if (url === '/nutrition/recipes') return Promise.resolve([sampleRecipe]);
      if (url.startsWith('/nutrition/meal-plans/week')) return Promise.resolve(sampleWeekPlan());
      if (url === '/nutrition/meal-plans/templates') return Promise.resolve([]);
      return Promise.resolve(null);
    });

    const wrapper = mount(HeroHouseView, { global: { stubs } });
    await flushPromises();

    const tabs = wrapper.findAll('[role="tab"]');
    const recipesTab = tabs[1];
    const profileTab = tabs[2];
    expect(recipesTab).toBeDefined();
    expect(profileTab).toBeDefined();

    await recipesTab?.trigger('click');
    expect(wrapper.text()).toContain('Frango com arroz e brócolis');
    expect(wrapper.text()).not.toContain('R$ 28.50');

    await profileTab?.trigger('click');
    const aiCheckbox = wrapper.get('[data-toggle="allow-health-ai"]').element as HTMLInputElement;
    expect(aiCheckbox.checked).toBe(false);
    const numberlessCheckbox = wrapper.get('[data-toggle="numberless-mode"]')
      .element as HTMLInputElement;
    expect(numberlessCheckbox.checked).toBe(true);

    await wrapper.get('[data-action="export-health"]').trigger('click');
    await flushPromises();
    expect(apiFetch.get).toHaveBeenCalledWith('/nutrition/export');
    wrapper.unmount();
  });

  it('sincroniza com a rotina, repete semana anterior e salva perfil/receita', async () => {
    apiFetch.fetch.mockResolvedValue(sampleProfile());
    apiFetch.post.mockResolvedValue(sampleWeekPlan());

    const wrapper = mount(HeroHouseView, { global: { stubs } });
    await flushPromises();

    await wrapper.get('[data-action="sync-routine"]').trigger('click');
    await wrapper.get('[data-action="repeat-prev"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith('/nutrition/meal-plans/week/sync-routine', {
      weekStart: '2026-12-28',
    });
    expect(apiFetch.post).toHaveBeenCalledWith('/nutrition/meal-plans/week/repeat', {
      targetWeekStart: '2026-12-28',
    });

    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[2]?.trigger('click');
    await wrapper.get('form.profile-form').trigger('submit');
    await flushPromises();
    expect(apiFetch.fetch).toHaveBeenCalledWith(
      '/nutrition/profile',
      expect.objectContaining({ method: 'PUT' }),
    );
    wrapper.unmount();
  });
});
