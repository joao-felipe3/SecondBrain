import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HeroHouseView from '~/features/home/components/HeroHouseView.vue';
import {
  scaleFoodToLoggedItem,
  useNutritionIntake,
} from '~/features/home/composables/useNutritionIntake';
import {
  todayDateKeyLocal,
  type BarcodeLookupResult,
  type DailyNutritionSummary,
  type FoodReferenceItem,
  type HealthProfile,
  type MealLogItem,
  type ParsedMealDraftResult,
  type WeeklyMealPlan,
  type WeeklyMicronutrientsSummary,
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

const baseProfile = (numberlessMode = false): HealthProfile => ({
  id: 'p1',
  goal: 'maintain',
  goalNote: '',
  allergies: [],
  restrictions: [],
  dislikes: [],
  equipment: [],
  trainingDays: [1, 3, 5],
  defaultMealSlots: [],
  privacy: { allowHealthAi: false },
  numberlessMode,
  nutritionTargets: {
    effectiveFrom: '2026-12-28',
    prescribedBy: 'Nutricionista',
    defaultRanges: {
      kcal: { min: 2000, max: 2300 },
      proteinG: { min: 130, max: 160 },
      carbsG: { min: 220, max: 280 },
      fatG: { min: 55, max: 75 },
      fiberG: { min: 25, max: 40 },
    },
    useTrainingDayTargets: true,
    trainingDayRanges: {
      kcal: { min: 2300, max: 2600 },
      proteinG: { min: 140, max: 170 },
      carbsG: { min: 260, max: 320 },
      fatG: { min: 55, max: 75 },
      fiberG: { min: 25, max: 40 },
    },
    restDayRanges: {
      kcal: { min: 1850, max: 2100 },
      proteinG: { min: 130, max: 160 },
      carbsG: { min: 180, max: 230 },
      fatG: { min: 60, max: 80 },
      fiberG: { min: 25, max: 40 },
    },
  },
});

const todayKey = todayDateKeyLocal();

const sampleWeekPlan: WeeklyMealPlan = {
  id: 'plan1',
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  persisted: true,
  isTemplate: false,
  templateName: null,
  notes: '',
  routineSyncedAt: null,
  slots: [
    {
      id: `${todayKey}:lunch`,
      date: todayKey,
      dayOfWeek: 3,
      slotKey: 'lunch',
      label: 'Almoço',
      plannedMinute: 750,
      location: 'work',
      availableMinutes: 45,
      canReheat: true,
      routineHint: null,
      recipeId: null,
      mealTitle: 'Frango com arroz e feijão',
      servings: 1,
      planBRecipeId: null,
      planBTitle: 'Sanduíche natural',
      activeChoice: 'primary',
      status: 'planned',
      notes: '',
      warnings: [],
    },
  ],
};

const sampleTacoFood: FoodReferenceItem = {
  id: 'taco-arroz-branco',
  name: 'Arroz branco cozido',
  category: 'Cereais',
  barcode: null,
  source: 'taco_unicamp',
  sourceAttribution: 'Tabela TACO (4ª ed., NEPA/UNICAMP)',
  reliableMicronutrients: true,
  per100g: { kcal: 128, proteinG: 2.5, carbsG: 28.1, fatG: 0.2, fiberG: 1.6 },
  microsPer100g: {
    ironMg: 0.1,
    calciumMg: 4,
    potassiumMg: 15,
    vitaminCMg: 0,
    vitaminDMcg: 0,
    vitaminB12Mcg: 0,
    magnesiumMg: 2,
    sodiumMg: 1,
  },
  householdMeasures: [{ label: '1 escumadeira média', grams: 90 }],
};

const noDataSummary: DailyNutritionSummary = {
  date: todayKey,
  weekStart: '2026-12-28',
  status: 'no_data',
  statusLabel: 'Sem dado',
  dayMode: 'training',
  effectiveFrom: '2026-12-28',
  prescribedBy: 'Nutricionista',
  loggedMealsCount: 0,
  plannedSlotsCount: 1,
  planned: { kcal: 620, proteinG: 48, carbsG: 72, fatG: 12, fiberG: 9 },
  eaten: null,
  comparison: {
    kcal: { planned: 620, eaten: null, target: { min: 2300, max: 2600 }, status: 'no_data' },
    proteinG: { planned: 48, eaten: null, target: { min: 140, max: 170 }, status: 'no_data' },
    carbsG: { planned: 72, eaten: null, target: { min: 260, max: 320 }, status: 'no_data' },
    fatG: { planned: 12, eaten: null, target: { min: 55, max: 75 }, status: 'no_data' },
    fiberG: { planned: 9, eaten: null, target: { min: 25, max: 40 }, status: 'no_data' },
  },
};

const sampleWeeklyMicros: WeeklyMicronutrientsSummary = {
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  loggedDaysCount: 2,
  totalDays: 7,
  reliableDataPercent: 85,
  reliabilityNote: '85% dos itens têm dado confiável (base TACO).',
  disclaimer: 'Informativo e não aponta deficiências.',
  days: [
    { date: '2026-12-28', status: 'logged', mealsCount: 3 },
    { date: '2026-12-29', status: 'no_data', mealsCount: 0 },
  ],
  averages: [{ key: 'ironMg', label: 'Ferro', unit: 'mg', dailyAverage: 9.4 }],
};

const sampleLog: MealLogItem = {
  id: 'log1',
  date: todayKey,
  weekStart: '2026-12-28',
  slotId: `${todayKey}:lunch`,
  mealType: 'any',
  title: 'Frango com arroz e feijão',
  fromPlannedSlot: true,
  portionMultiplier: 1,
  items: [scaleFoodToLoggedItem(sampleTacoFood, 90, '1 escumadeira média')],
  totals: { kcal: 115, proteinG: 2.3, carbsG: 25.3, fatG: 0.2, fiberG: 1.4 },
  microTotals: {
    ironMg: 0.1,
    calciumMg: 3.6,
    potassiumMg: 14,
    vitaminCMg: 0,
    vitaminDMcg: 0,
    vitaminB12Mcg: 0,
    magnesiumMg: 1.8,
    sodiumMg: 1,
  },
  notes: '',
};

describe('Registro e Nutrição (Fase 19 — Fatia 5)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/nutrition/profile') return Promise.resolve(baseProfile(false));
      if (url === '/nutrition/recipes') return Promise.resolve([]);
      if (url.startsWith('/nutrition/meal-plans/week')) return Promise.resolve(sampleWeekPlan);
      if (url === '/nutrition/meal-plans/templates') return Promise.resolve([]);
      if (url.startsWith('/nutrition/logs?date=')) return Promise.resolve([sampleLog]);
      if (url.startsWith('/nutrition/summary/day')) return Promise.resolve(noDataSummary);
      if (url.startsWith('/nutrition/summary/week-micros')) return Promise.resolve(sampleWeeklyMicros);
      if (url.startsWith('/nutrition/foods/barcode/')) {
        const res: BarcodeLookupResult = {
          found: true,
          barcode: '7891000100103',
          food: {
            ...sampleTacoFood,
            id: 'off:7891000100103',
            name: 'Iogurte Natural',
            barcode: '7891000100103',
            source: 'open_food_facts',
            sourceAttribution: 'Open Food Facts (ODbL)',
            reliableMicronutrients: false,
          },
          sourceAttribution: 'Open Food Facts (ODbL)',
          message: 'Encontrado no Open Food Facts.',
        };
        return Promise.resolve(res);
      }
      if (url.startsWith('/nutrition/foods')) {
        return Promise.resolve({
          attribution: 'Tabela TACO (4ª ed., NEPA/UNICAMP)',
          foods: [sampleTacoFood],
        });
      }
      return Promise.resolve(null);
    });

    apiFetch.post.mockImplementation((url: string) => {
      if (url === '/nutrition/logs/parse-text') {
        const draft: ParsedMealDraftResult = {
          requiresConfirmation: true,
          usedAi: false,
          aiDisabledByPrivacy: true,
          note: 'IA desligada — interpretado localmente pela base TACO.',
          items: [scaleFoodToLoggedItem(sampleTacoFood, 90, '1 escumadeira média')],
          totals: { kcal: 115, proteinG: 2.3, carbsG: 25.3, fatG: 0.2, fiberG: 1.4 },
        };
        return Promise.resolve(draft);
      }
      if (url === '/nutrition/foods') return Promise.resolve(sampleTacoFood);
      return Promise.resolve(sampleLog);
    });

    apiFetch.patch.mockResolvedValue({ ...sampleLog, portionMultiplier: 1.5 });
    apiFetch.remove.mockResolvedValue({ deleted: true });
  });

  it('exibe "Sem dado" em dia vazio, registra 1 toque, busca TACO, consulta código de barras e confirma texto livre', async () => {
    const wrapper = mount(HeroHouseView, { global: { stubs } });
    await flushPromises();

    // Aba 4: Registro & Nutrição
    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[3]?.trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-day-status="true"]').text()).toContain('Sem dado');
    expect(wrapper.find('[data-eaten-metric="kcal"]').text()).toContain('Sem dado');
    expect(wrapper.text()).toContain('Dado confiável: 85%');
    expect(wrapper.text()).toContain('não aponta deficiências');

    // Registro em 1 toque do planejado
    await wrapper.get(`[data-log-slot="${todayKey}:lunch"]`).trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/logs/from-slot',
      expect.objectContaining({ slotId: `${todayKey}:lunch`, portionMultiplier: 1 }),
    );

    // Ajuste rápido de porção e exclusão
    await wrapper.get('[data-portion-up="log1"]').trigger('click');
    await flushPromises();
    expect(apiFetch.patch).toHaveBeenCalledWith('/nutrition/logs/log1', { portionMultiplier: 1.5 });

    // Registro via medida caseira TACO
    await wrapper.get('[data-log-food="taco-arroz-branco-90"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/logs',
      expect.objectContaining({ title: 'Arroz branco cozido' }),
    );

    // Código de barras Open Food Facts + salvar correção manual + registrar
    await wrapper
      .findAll('.filter-pill')
      .find((b) => b.text().includes('Código de barras'))
      ?.trigger('click');
    await wrapper.get('input[aria-label="Código de barras do produto"]').setValue('7891000100103');
    await wrapper.get('form.template-save-form').trigger('submit');
    await flushPromises();
    expect(wrapper.text()).toContain('Open Food Facts (ODbL)');
    await wrapper.get('[data-action="save-barcode-correction"]').trigger('click');
    await wrapper.get('[data-action="log-barcode-item"]').trigger('click');
    await flushPromises();
    expect(apiFetch.post).toHaveBeenCalledWith(
      '/nutrition/foods',
      expect.objectContaining({ barcode: '7891000100103' }),
    );

    // Texto livre sempre exige confirmação antes de salvar
    await wrapper
      .findAll('.filter-pill')
      .find((b) => b.text().includes('Texto livre'))
      ?.trigger('click');
    await wrapper
      .get('input[aria-label="Descreva o que você comeu"]')
      .setValue('1 escumadeira de arroz');
    await wrapper.get('form.template-save-form').trigger('submit');
    await flushPromises();
    expect(wrapper.find('[data-parsed-confirmation="true"]').exists()).toBe(true);
    await wrapper.get('[data-action="confirm-parsed-meal"]').trigger('click');
    await flushPromises();

    // Remove registro
    await wrapper.get('button[aria-label="Remover registro alimentar"]').trigger('click');
    await flushPromises();
    expect(apiFetch.remove).toHaveBeenCalledWith('/nutrition/logs/log1');

    // Aba 3: Perfil & Metas em faixas (Itens 2 e 3)
    await tabs[2]?.trigger('click');
    await flushPromises();
    expect(wrapper.text()).toContain('Metas em faixas');
    await wrapper.get('input[aria-label="Calorias (kcal) mínimo"]').setValue('2050');
    await wrapper.get('[data-toggle="training-day-targets"]').setValue(false);
    await flushPromises();

    wrapper.unmount();
  });

  it('respeita Modo sem números ocultando calorias, faixas e micronutrientes numéricos (Item 4)', async () => {
    apiFetch.get.mockImplementation((url: string) => {
      if (url === '/nutrition/profile') return Promise.resolve(baseProfile(true));
      if (url === '/nutrition/recipes') return Promise.resolve([]);
      if (url.startsWith('/nutrition/meal-plans/week')) return Promise.resolve(sampleWeekPlan);
      if (url === '/nutrition/meal-plans/templates') return Promise.resolve([]);
      if (url.startsWith('/nutrition/logs?date=')) return Promise.resolve([]);
      if (url.startsWith('/nutrition/summary/day')) return Promise.resolve(noDataSummary);
      if (url.startsWith('/nutrition/summary/week-micros')) return Promise.resolve(sampleWeeklyMicros);
      if (url.startsWith('/nutrition/foods')) {
        return Promise.resolve({ attribution: 'TACO', foods: [sampleTacoFood] });
      }
      return Promise.resolve(null);
    });

    const wrapper = mount(HeroHouseView, { global: { stubs } });
    await flushPromises();

    const tabs = wrapper.findAll('[role="tab"]');
    await tabs[3]?.trigger('click');
    await flushPromises();

    expect(wrapper.find('[data-numberless-active="true"]').exists()).toBe(true);
    expect(wrapper.find('[data-weekly-micros="true"]').exists()).toBe(false);
    expect(wrapper.find('[data-eaten-metric="kcal"]').exists()).toBe(false);

    // Também cobre navegação de dia e erro no composable useNutritionIntake
    const intake = useNutritionIntake();
    await intake.stepDate(-1);
    intake.clearParsedDraft();
    apiFetch.get.mockRejectedValueOnce(new Error('Falha de rede'));
    expect(await intake.searchFoods('feijao')).toBeNull();
    expect(intake.error.value).toBe('Falha de rede');

    wrapper.unmount();
  });
});
