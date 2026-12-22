import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  refreshMonitoringIfLoaded,
  resetMonitoringState,
  useMonitoring,
  type DopamineCategoryView,
} from '~/composables/useMonitoring';
import DopamineSourcesTab from '~/features/monitoring/components/DopamineSourcesTab.vue';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const category = (
  id: DopamineCategoryView['id'],
  dailyQuotaMinutes: number | null,
  enabled = true,
): DopamineCategoryView => ({ id, enabled, sources: [], dailyQuotaMinutes });

let usage: Record<string, number> | null;

beforeEach(() => {
  setActivePinia(createPinia());
  resetMonitoringState();
  usage = { social: 1_499, games: 30, shopping: 600 };
  http.get.mockReset().mockImplementation(async (url: string) => {
    if (url.includes('/guardian/usage')) {
      if (!usage) throw new Error('fora do ar');
      return { usage };
    }
    if (!url.endsWith('/guardian')) return [];
    return {
      schedule: { mode: 'always', daysOfWeek: [1], startMinute: 0, endMinute: 0 },
      softBlock: { focus: true, breaks: false },
      shareDetails: false,
      categories: [
        category('social', 30),
        category('games', null),
        category('news', null),
        category('shopping', 20, false),
      ],
    };
  });
});

const mountTab = async () => {
  const wrapper = mount(DopamineSourcesTab);
  await flushPromises();
  return wrapper;
};

describe('contador da cota (Fase 13, item 10)', () => {
  it('mostra o tempo de hoje, com barra só para quem tem cota', async () => {
    const w = await mountTab();
    const rows = w.findAll('.dopamine-usage');
    expect(rows.map((r) => r.text())).toEqual(['24 de 30 min hoje', 'menos de 1 min hoje']);
    expect(rows.map((r) => r.find('progress').exists())).toEqual([true, false]);
  });

  it('se atualiza quando chega um sinal novo', async () => {
    const w = await mountTab();
    await useMonitoring().loadSignals();
    usage = { social: 1_860 };
    refreshMonitoringIfLoaded();
    await flushPromises();
    expect(w.find('.dopamine-usage').text()).toBe('31 de 30 min hoje');
  });

  it('sem o contador, as cotas continuam editáveis', async () => {
    usage = null;
    const w = await mountTab();
    expect(w.find('.dopamine-usage').exists()).toBe(false);
    expect(w.findAll('.dopamine-quota input')).toHaveLength(4);
  });
});
