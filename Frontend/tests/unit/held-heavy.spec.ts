import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, ref } from 'vue';
import HeldHeavyLine from '~/features/durability/components/HeldHeavyLine.vue';
import { useDay } from '~/features/day/composables/useDay';
import { resetDurabilityState } from '~/composables/useDurability';
import { clearNotices, useNotices } from '~/composables/ui/useNotice';
import { todayKey } from '~/composables/utils/dayKeys';
import type { LightDayView } from '~/composables/utils/effort';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
const api = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: () => Promise.resolve({ data: null, error: null }),
    put: () => Promise.resolve({ data: null, error: null }),
  }),
}));
const light = ref<LightDayView | null>(null);
vi.mock('~/composables/useDayPlan', () => ({
  useDayPlan: () => ({
    dayFactor: ref(1),
    plan: ref({
      top: [],
      blocks: [],
      risks: [],
      today: { shown: [], hidden: [] },
      get lightDay() {
        return light.value;
      },
    }),
  }),
}));

const debt = (...heldIds: string[]): LightDayView => ({
  reason: 'debt',
  heldBack: heldIds.length,
  heldIds,
});

beforeEach(() => {
  setActivePinia(createPinia());
  window.localStorage.clear();
  resetDurabilityState();
  clearNotices();
  http.post.mockReset().mockResolvedValue({ holdsHeavy: false });
  api.get.mockReset().mockResolvedValue({ data: null, error: new Error('fora do ar') });
});

describe('Missões pesadas com dívida de manutenção', () => {
  it('diz quantas saíram e as traz de volta com um toque', async () => {
    const w = mount(HeldHeavyLine, { props: { light: debt('a', 'b') } });
    expect(w.text()).toContain('2 pesadas fora das sugestões');
    await w.find('button').trigger('click');
    await flushPromises();
    expect(http.post).toHaveBeenCalledWith(expect.stringMatching(/\/show-heavy$/), {});
    expect(w.find('button').exists()).toBe(false);
    // no dia seguinte a dívida pode voltar a tirar
    await w.setProps({ light: null });
    await w.setProps({ light: debt('a') });
    expect(w.text()).toContain('1 pesada fora');
  });

  it('se a chamada falha, avisa e a linha fica', async () => {
    http.post.mockRejectedValue(new Error('fora do ar'));
    const w = mount(HeldHeavyLine, { props: { light: debt('a') } });
    await w.find('button').trigger('click');
    await flushPromises();
    expect(w.find('button').exists()).toBe(true);
    expect(useNotices().notices.value).toHaveLength(1);
  });

  it('não aparece sem dívida nem quando nada saiu', () => {
    for (const value of [null, undefined, debt(), { ...debt('a'), reason: 'survival' as const }])
      expect(
        mount(HeldHeavyLine, { props: { light: value } })
          .find('button')
          .exists(),
      ).toBe(false);
  });

  it('a pesada que já tinha janela continua nela; a sem janela sai', async () => {
    const task = (_id: string) => ({ _id, name: _id, pomodorosPlanned: 1, difficult: 3 });
    useTaskStore().tasks = [task('marcada'), task('solta')] as any;
    light.value = debt('marcada', 'solta');
    let day!: ReturnType<typeof useDay>;
    const w = mount(
      defineComponent({
        setup() {
          day = useDay(todayKey());
          return () => h('div');
        },
      }),
    );
    await flushPromises();
    day.budget.value = {
      windows: [{ start: 540, end: 720, minutes: 180, fit: 'maker' }],
      plannableMinutes: 180,
    } as any;
    expect(day.chips.value).toEqual([]);
    day.replace({ marcada: 0 });
    expect(day.chips.value.map((chip) => chip.id)).toEqual(['marcada']);
    expect(day.chipsIn(0).map((chip) => chip.id)).toEqual(['marcada']);
    expect(day.tray.value).toEqual([]);
    w.unmount();
  });
});
