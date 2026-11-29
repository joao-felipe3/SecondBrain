import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  impactLabel,
  probabilityLabel,
  riskSummary,
  sortRisks,
  type Risk,
} from '~/composables/features/useRisks';

const calls: Array<{ method: string; url: string; body?: unknown }> = [];
const responses = new Map<string, unknown>();
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => {
    const reply = (method: string) => async (body?: unknown) => {
      calls.push({ method, url, body });
      return { data: responses.get(`${method} ${url}`) ?? null, error: null };
    };
    return { get: reply('GET'), post: reply('POST'), patch: reply('PATCH'), remove: reply('DELETE') };
  },
}));
vi.mock('~/components/features/projects/sections/EVMDashboard.vue', () => ({
  default: { name: 'EVMDashboard', template: '<div class="evm-stub" />' },
}));

import RiskPage from '~/components/features/projects/pages/RiskPage.vue';

const risk = (over: Partial<Risk> = {}): Risk => ({
  _id: 'r1',
  projectId: 'p1',
  description: 'Abandonar o estudo por falta de progresso',
  probability: 50,
  impact: 5,
  severity: 'média',
  trigger: 'Duas semanas sem sessão',
  mitigationPlan: 'Marcar 3 sessões curtas',
  status: 'identificado',
  source: 'ai',
  ...over,
});

describe('useRisks', () => {
  it('probabilidade e impacto em palavras', () => {
    expect(probabilityLabel(75)).toBe('Muito provável (75%)');
    expect(probabilityLabel(10)).toBe('Improvável (10%)');
    expect(impactLabel(4)).toBe('Impacto grande (4/5)');
  });

  it('abertos e mais graves primeiro; resumo do topo', () => {
    const list = [
      risk({ _id: 'a', status: 'resolvido', severity: 'alta' }),
      risk({ _id: 'b', severity: 'baixa' }),
      risk({ _id: 'c', severity: 'alta' }),
    ];
    expect(sortRisks(list).map((r) => r._id)).toEqual(['c', 'b', 'a']);
    expect(riskSummary(list)).toBe('2 riscos em aberto, 1 alto.');
  });
});

describe('Registro de Riscos (página)', () => {
  beforeEach(() => {
    calls.length = 0;
    responses.clear();
  });

  it('avalia sem mandar texto fixo e mostra sinal de alerta e ação', async () => {
    responses.set('GET /projects/p1/risks', [risk()]);
    responses.set('POST /projects/p1/assess-risks', [risk()]);
    const wrapper = mount(RiskPage, { props: { project: { _id: 'p1' } as any, editing: false } });
    await flushPromises();

    expect(wrapper.text()).toContain('Sinal de alerta: Duas semanas sem sessão');
    expect(wrapper.text()).toContain('Ação: Marcar 3 sessões curtas');
    expect(wrapper.text()).toContain('Provável (50%)');

    await wrapper.find('.ledger-head v-btn').trigger('click');
    await flushPromises();
    const assess = calls.find((c) => c.url === '/projects/p1/assess-risks');
    expect(assess?.method).toBe('POST');
    expect(JSON.stringify(assess?.body)).not.toContain('Analisar riscos do projeto utilizando LLM');
  });

  it('"Virar tarefa" chama a criação da tarefa e marca o risco', async () => {
    responses.set('GET /projects/p1/risks', [risk()]);
    responses.set('POST /projects/p1/risks/r1/task', { taskId: 't9', waveNumber: 2 });
    const wrapper = mount(RiskPage, { props: { project: { _id: 'p1' } as any, editing: false } });
    await flushPromises();

    const button = wrapper.findAll('v-btn').find((b) => b.text().includes('Virar tarefa'));
    expect(button).toBeTruthy();
    await button!.trigger('click');
    await flushPromises();

    expect(calls.some((c) => c.method === 'POST' && c.url === '/projects/p1/risks/r1/task')).toBe(true);
    expect(wrapper.text()).toContain('Tarefa criada na Onda 2');
    expect(wrapper.text()).toContain('Virou tarefa');
  });
});
