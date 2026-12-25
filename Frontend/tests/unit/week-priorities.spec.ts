// Prioridades da semana no plano do dia (Fase 17B, item 11).
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';

const request = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/http', async (original) => ({
  ...(await original<typeof import('~/composables/api/http')>()),
  apiRequest: request,
}));

import WeekPriorities from '~/features/planning/components/WeekPriorities.vue';
import { resetWeekPriorities } from '~/composables/useWeekPriorities';
import { addDays, todayKey } from '~/composables/utils/dayKeys';
import { useTaskStore } from '~/stores/task';

const item = (id: string, name: string, extra: object = {}) => ({
  id,
  name,
  taskId: null,
  done: false,
  ...extra,
});
const open = async (items: unknown[], chosenOn: string | null = todayKey()) => {
  request.mockResolvedValue({ chosenOn, items });
  const wrapper = mount(WeekPriorities, {
    global: { stubs: { NuxtLink: { template: '<a :href="to"><slot /></a>', props: ['to'] } } },
  });
  await flushPromises();
  return wrapper;
};

beforeEach(() => {
  setActivePinia(createPinia());
  resetWeekPriorities();
  request.mockReset();
});

describe('WeekPriorities', () => {
  it('sem prioridades, ou com as de uma semana que passou, não aparece', async () => {
    expect((await open([])).find('section').exists()).toBe(false);
    resetWeekPriorities();
    const old = await open([item('x', 'Velha')], addDays(todayKey(), -8));
    expect(old.find('section').exists()).toBe(false);
    resetWeekPriorities();
    const last = await open([item('x', 'Ainda vale')], addDays(todayKey(), -7));
    expect(last.find('section').exists()).toBe(true);
  });

  it('a tarefa leva ao mural e aparece feita assim que é concluída', async () => {
    const store = useTaskStore();
    store.tasks = [{ _id: 't1', name: 'Nome novo', isConcluded: false }] as any;
    const wrapper = await open([item('x', 'Nome antigo', { taskId: 't1' })]);
    expect(wrapper.find('a').attributes('href')).toBe('/tasks?taskId=t1');
    expect(wrapper.text()).toContain('Nome novo');
    store.tasks = [{ _id: 't1', name: 'Nome novo', isConcluded: true }] as any;
    await flushPromises();
    expect(wrapper.find('a').exists()).toBe(false);
    expect(wrapper.find('.is-done').text()).toContain('Nome novo, feita');
  });

  it('o que foi escrito à mão é marcado ali mesmo', async () => {
    const wrapper = await open([item('x', 'Descansar')]);
    request.mockResolvedValue({
      chosenOn: todayKey(),
      items: [item('x', 'Descansar', { done: true })],
    });
    await wrapper.find('[role="checkbox"]').trigger('click');
    await flushPromises();
    expect(request).toHaveBeenLastCalledWith('/week-priorities/x/done', {
      method: 'PUT',
      body: { done: true },
    });
    expect(wrapper.find('[role="checkbox"]').attributes('aria-checked')).toBe('true');
  });
});
