// Resumo do mês (Fase 17B, item 26): dois meses lado a lado, sem nota nem cobrança.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { reactive } from 'vue';

const http = vi.hoisted(() => ({ get: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => http.get(path) }),
}));
const route = reactive({ path: '/evolution', query: { tab: 'month' } });
vi.mock('vue-router', () => ({ useRoute: () => route, useRouter: () => ({ replace: vi.fn() }) }));

import EvolutionRoom from '~/features/evolution/components/EvolutionRoom.vue';
import {
  comparedWith,
  monthFinding,
  monthRows,
  monthShift,
  type EvolutionMonthView,
} from '~/features/evolution/utils/month';

const project = (id: string | null, minutes: number, before: number | null, done: string[] = []) => ({
  id,
  name: id && `Projeto ${id}`,
  minutes,
  minutesBefore: before,
  done,
});
const view = (extra: Partial<EvolutionMonthView> = {}): EvolutionMonthView => ({
  month: '2026-12',
  from: '2026-12-01',
  to: '2026-12-24',
  running: true,
  firstMonth: '2026-11',
  thisMonth: '2026-12',
  now: { minutes: 90, tasks: 7, routine: 4 },
  before: {
    month: '2026-11',
    from: '2026-11-01',
    to: '2026-11-24',
    minutes: 120,
    tasks: 5,
    routine: 6,
  },
  projects: [project('a', 90, 60, ['1', '2', '3', '4', '5', '6', '7']), project(null, 0, 60)],
  ...extra,
});

describe('contas do mês', () => {
  it('anda de mês em mês, passando pelo ano', () => {
    expect(monthShift('2026-12', 1)).toBe('2027-01');
    expect(monthShift('2027-01', -1)).toBe('2026-12');
    expect(monthShift('2027-02', 1)).toBe('2027-03');
  });

  it('diz o que houve e com o que compara, sem julgar', () => {
    expect(monthFinding(view())).toMatch(/^Até aqui, .* e 7 missões concluídas\.$/);
    expect(comparedWith(view())).toBe('“Antes” é novembro até o dia 24.');
    expect(comparedWith(view({ running: false }))).toBe('“Antes” é novembro.');
    expect(comparedWith(view({ before: null }))).toBe('');
  });

  it('as horas por projeto juntam o que passa de seis linhas', () => {
    const projects = Array.from({ length: 8 }, (_, i) => project(`p${i}`, 80 - i, 10));
    const rows = monthRows(view({ projects }));
    expect(rows).toHaveLength(6);
    expect(rows.at(-1)).toMatchObject({ key: 'rest', name: 'Outros 3', value: 75 + 74 + 73 });
    expect(rows.at(-1)!.text).toContain('antes');
    expect(monthRows(view()).map((row) => row.key)).toEqual(['a']);
  });
});

describe('a visão "Mês"', () => {
  let wrapper: VueWrapper;
  const open = async (data: unknown) => {
    http.get.mockReset().mockResolvedValue({ data, error: data ? null : { status: 500 } });
    wrapper = mount(EvolutionRoom);
    await flushPromises();
  };
  beforeEach(() => http.get.mockReset());
  afterEach(() => wrapper.unmount());
  const arrow = (label: string) => wrapper.find(`button[aria-label="${label}"]`);

  it('mostra os números, o mês anterior ao lado e o que ficou pronto', async () => {
    await open(view());
    expect(http.get).toHaveBeenCalledWith('/evolution/month');
    expect(wrapper.text()).toContain('Como foi dezembro?');
    expect(wrapper.findAll('.figures > div').map((div) => div.findAll('dd')[1]!.text())).toEqual([
      expect.stringContaining('antes: '),
      'antes: 5',
      'antes: 6',
    ]);
    expect(wrapper.find('.project h3').text()).toContain('Projeto a');
    expect(wrapper.find('summary').text()).toBe('Mais 1');
  });

  it('as setas pedem outro mês e param no primeiro registro e no mês de agora', async () => {
    await open(view());
    expect(arrow('Mês seguinte').attributes('disabled')).toBeDefined();
    http.get.mockResolvedValue({
      data: view({ month: '2026-11', running: false, before: null }),
      error: null,
    });
    await arrow('Mês anterior').trigger('click');
    await flushPromises();
    expect(http.get).toHaveBeenLastCalledWith('/evolution/month?month=2026-11');
    expect(wrapper.text()).toContain('Como foi novembro?');
    expect(arrow('Mês anterior').attributes('disabled')).toBeDefined();
    expect(arrow('Mês seguinte').attributes('disabled')).toBeUndefined();
  });

  it('mês sem registro diz só isso', async () => {
    await open(view({ now: { minutes: 0, tasks: 0, routine: 0 }, projects: [] }));
    expect(wrapper.text()).toContain('Nada registrado neste mês.');
    expect(wrapper.find('.project').exists()).toBe(false);
  });
});
