import { mount } from '@vue/test-utils';
import { describe, expect, it } from 'vitest';
import WeeklyMealPlanPanel from '~/features/home/components/WeeklyMealPlanPanel.vue';
import { todayDateKeyLocal, type WeeklyMealPlan } from '~/features/home/kitchen.types';

const slot = (slotKey: string, label: string, plannedMinute: number) => ({
  id: `2026-01-05_${slotKey}`,
  date: '2026-01-05',
  dayOfWeek: 1,
  slotKey,
  label,
  plannedMinute,
  location: 'home',
  availableMinutes: 30,
  canReheat: true,
  mealTitle: '',
  recipeId: null,
  planBTitle: '',
  planBRecipeId: null,
  activeChoice: 'primary',
  status: 'planned',
  warnings: [],
  routineHint: '',
});

// um dia que não é hoje: a primeira refeição abre, sem depender da hora
const plan = {
  weekStart: '2026-01-05',
  weekEnd: '2026-01-11',
  slots: [slot('breakfast', 'Café da manhã', 450), slot('lunch', 'Almoço', 750)],
} as unknown as WeeklyMealPlan;

const panel = (compact: boolean) =>
  mount(WeeklyMealPlanPanel, {
    props: { plan, recipes: [], templates: [], busy: false, compact },
  });

describe('Cardápio no quadro da Cozinha', () => {
  it('mostra uma refeição por vez e troca pela aba', async () => {
    expect(todayDateKeyLocal()).not.toBe('2026-01-05');
    const wrapper = panel(true);
    const shown = () => wrapper.findAll('.meal-slot-card').map((c) => c.attributes('data-slot-id'));

    expect(shown()).toEqual(['2026-01-05_breakfast']);
    await wrapper.findAll('.meal-tabs [role="tab"]')[1]!.trigger('click');
    expect(shown()).toEqual(['2026-01-05_lunch']);
  });

  it('fora do quadro continua com todas as refeições e sem abas', () => {
    const wrapper = panel(false);

    expect(wrapper.findAll('.meal-slot-card')).toHaveLength(2);
    expect(wrapper.find('.meal-tabs').exists()).toBe(false);
  });
});
