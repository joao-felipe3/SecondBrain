import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  donePct,
  hoursText,
  missingGoals,
  wavesText,
  type YearPlan,
} from '~/composables/features/useYearlyPlan';

const calls: Array<{ method: string; url: string; body?: unknown }> = [];
let getReply: unknown = [];
let patchReply: unknown = [];
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => ({
    get: async () => {
      calls.push({ method: 'GET', url });
      return { data: getReply, error: null };
    },
    patch: async (body: unknown) => {
      calls.push({ method: 'PATCH', url, body });
      return { data: patchReply, error: null };
    },
  }),
}));

import YearlyGoalsPage from '~/components/features/projects/pages/YearlyGoalsPage.vue';

const year = (over: Partial<YearPlan> = {}): YearPlan => ({
  year: 2026,
  state: 'current',
  goal: null,
  plannedHours: 40,
  doneHours: 10,
  waveNumbers: [1, 2],
  packages: [{ name: 'Pinyin', hours: 30 }],
  milestones: [],
  ...over,
});

const plan: YearPlan[] = [
  year({ goal: 'Dominar o Pinyin' }),
  year({
    year: 2027,
    state: 'future',
    goal: null,
    plannedHours: 260,
    doneHours: 0,
    waveNumbers: [3, 4, 5],
  }),
  year({
    year: 2028,
    state: 'future',
    goal: 'Passar no HSK 3',
    milestones: [{ date: '2028-01-31T12:00:00.000Z', label: 'Data pedida (marco)' }],
  }),
];

describe('useYearlyPlan', () => {
  it('textos de horas, ondas e progresso', () => {
    expect(hoursText(plan[0]!)).toBe('10h feitas de 40h');
    expect(hoursText(plan[1]!)).toBe('260h planejadas');
    expect(wavesText([3, 4, 5])).toBe('Ondas 3–5');
    expect(wavesText([4])).toBe('Onda 4');
    expect(donePct(plan[0]!)).toBe(25);
  });

  it('anos sem meta, do atual em diante', () => {
    expect(missingGoals(plan)).toEqual([2027]);
    expect(missingGoals([year({ state: 'past' })])).toEqual([]);
  });
});

describe('Metas por Ano (página)', () => {
  beforeEach(() => {
    calls.length = 0;
    getReply = plan;
    patchReply = plan;
  });

  it('um cartão por ano, com meta, horas, frentes e marco; avisa o ano sem meta', async () => {
    const w = mount(YearlyGoalsPage, { props: { project: { _id: 'p1' } } });
    await flushPromises();

    expect(calls[0]).toEqual({ method: 'GET', url: '/projects/p1/yearly-plan' });
    const cards = w.findAll('.year-card');
    expect(cards).toHaveLength(3);
    expect(cards[0]!.text()).toContain('Dominar o Pinyin');
    expect(cards[0]!.text()).toContain('10h feitas de 40h');
    expect(cards[0]!.text()).toContain('Pinyin (30h)');
    expect(cards[2]!.text()).toContain('Data pedida (marco)');
    expect(w.find('.goals-alert').text()).toContain('2027');
    // nada da matriz de correlação antiga
    expect(w.text()).not.toMatch(/Nenhuma|Fraca|Gerar matriz/);
  });

  it('escrever a meta de um ano grava pelo PATCH do ano', async () => {
    const w = mount(YearlyGoalsPage, { props: { project: { _id: 'p1' } } });
    await flushPromises();

    await w.findAll('.goal-text')[1]!.trigger('click');
    await w.find('.goal-input').setValue('  Passar no HSK 2 ');
    await w.find('.goal-btn.is-primary').trigger('click');
    await flushPromises();

    expect(calls.find((c) => c.method === 'PATCH')).toEqual({
      method: 'PATCH',
      url: '/projects/p1/yearly-goals/2027',
      body: { goal: 'Passar no HSK 2' },
    });
    expect(w.find('.goal-input').exists()).toBe(false);
  });
});
