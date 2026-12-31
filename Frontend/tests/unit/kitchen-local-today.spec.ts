import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WeeklyMealPlanPanel from '~/features/home/components/WeeklyMealPlanPanel.vue';
import { useNutritionIntake } from '~/features/home/composables/useNutritionIntake';
import type { MealPlanSlot, WeeklyMealPlan } from '~/features/home/kitchen.types';

const slot = (date: string, dayOfWeek: number): MealPlanSlot => ({
  id: `${date}:lunch`,
  date,
  dayOfWeek,
  slotKey: 'lunch',
  label: 'Almoço',
  plannedMinute: 750,
  location: 'work',
  availableMinutes: 45,
  canReheat: true,
  routineHint: null,
  recipeId: null,
  mealTitle: 'Frango com arroz',
  servings: 1,
  planBRecipeId: null,
  planBTitle: '',
  activeChoice: 'primary',
  status: 'planned',
  notes: '',
  warnings: [],
});

const plan: WeeklyMealPlan = {
  id: 'plan1',
  weekStart: '2026-12-28',
  weekEnd: '2027-01-03',
  persisted: true,
  isTemplate: false,
  templateName: null,
  notes: '',
  routineSyncedAt: null,
  slots: [slot('2026-12-29', 2), slot('2026-12-30', 3), slot('2026-12-31', 4)],
};

// Em UTC (como no CI) a data local e a UTC são a mesma; só um fuso diferente revela a mistura das duas.
describe('Cozinha: "hoje" é o dia local, não o dia em UTC', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'America/Sao_Paulo');
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it.each([
    ['23:30, quando em UTC já é amanhã', '2026-12-30T23:30:00-03:00', '2026-12-30'],
    ['00:30', '2026-12-30T00:30:00-03:00', '2026-12-30'],
  ])('às %s, o plano semanal e o registro abrem no mesmo dia', (_, instant, localDay) => {
    vi.setSystemTime(new Date(instant));

    const wrapper = mount(WeeklyMealPlanPanel, {
      props: { plan, recipes: [], templates: [], busy: false },
    });

    expect(wrapper.get('.day-pill.is-active').text()).toContain('30/12');
    expect(useNutritionIntake().selectedDate.value).toBe(localDay);
    wrapper.unmount();
  });
});
