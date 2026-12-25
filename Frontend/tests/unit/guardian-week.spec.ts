import { flushPromises, mount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '~/composables/api/http';
import { resetMonitoringState, useMonitoring } from '~/composables/useMonitoring';
import GuardianWeekPanels from '~/features/monitoring/components/GuardianWeekPanels.vue';
import type {
  GuardianHistoryView,
  GuardianReportView,
} from '~/features/monitoring/composables/useGuardianReport';

const http = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), patch: vi.fn(), remove: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));

const suggestion: GuardianReportView['suggestion'] = {
  reason: 'Você abriu Redes sociais 9 vezes nesta semana.',
  name: 'Se eu abrir Redes sociais',
  trigger: { type: 'dopamine-source', category: 'social' },
  action: { type: 'show-intention', message: 'O que eu vim fazer aqui?' },
  cooldownMinutes: 60,
};
const base = (): GuardianReportView => ({
  from: '2026-12-16',
  to: '2026-12-22',
  totalSeconds: 5400,
  previousSeconds: 7800,
  categories: [{ id: 'social', seconds: 5400, visits: 9 }],
  days: Array.from({ length: 7 }, (_, i) => ({
    dayKey: `2026-12-${16 + i}`,
    seconds: i === 6 ? 5400 : 0,
  })),
  peak: { startHour: 22, endHour: 0, seconds: 3600, category: 'social' },
  moments: { focus: 1, break: 5, 'after-focus': 1, other: 2 },
  suggestion,
});
const item = (id: string, extra: Partial<GuardianHistoryView> = {}): GuardianHistoryView => ({
  id,
  occurredAt: '2026-12-22T12:00:00.000Z',
  title: 'Se eu abrir Redes sociais',
  message: 'Ler 1 página',
  triggerType: 'dopamine-source',
  actionType: 'show-intention',
  status: 'accepted',
  ...extra,
});

let report: GuardianReportView;
let history: GuardianHistoryView[];

beforeEach(() => {
  setActivePinia(createPinia());
  resetMonitoringState();
  report = base();
  history = [];
  for (const mock of Object.values(http)) mock.mockReset();
  http.get.mockImplementation(async (url: string) =>
    url.includes('/guardian/history') ? history : report,
  );
});

const mountTab = async () => {
  const wrapper = mount(GuardianWeekPanels);
  await flushPromises();
  return wrapper;
};

describe('semana do Guardião (Fase 13, itens 11 e 20)', () => {
  it('resume a semana com fatos: total, comparação, pico e gatilho', async () => {
    const text = (await mountTab()).text();
    expect(text).toContain('1 h 30 min nos últimos 7 dias');
    expect(text).toContain('40 min a menos que nos 7 dias anteriores');
    expect(text).toContain('das 22h às 0h, mais em Redes sociais');
    expect(text).toContain('5 de 9 visitas começaram durante uma pausa');
  });

  it('não fala do que não tem base: sem semana anterior, sem pico e sem gatilho claro', async () => {
    report = {
      ...base(),
      previousSeconds: null,
      peak: null,
      moments: { focus: 1, break: 1, 'after-focus': 0, other: 9 },
      suggestion: null,
    };
    const text = (await mountTab()).text();
    for (const part of ['anteriores', 'Horário mais comum', 'Gatilho', 'Uma ideia']) {
      expect(text).not.toContain(part);
    }
  });

  it('conta os passes e as emergências da trava, mesmo sem fonte vista, e se cala em quem não a usa', async () => {
    expect((await mountTab()).text()).not.toContain('Fontes trancadas');
    report = {
      ...base(),
      totalSeconds: 0,
      categories: [],
      lock: { passMinutes: 95, freePasses: 2, emergencies: 0 },
    };
    const card = (await mountTab()).get('[aria-label="Fontes trancadas"]').text();
    expect(card).toContain('1 h 35 min');
    expect(card).toMatch(/Passes grátis\s*2/);
    expect(card).toMatch(/Emergências\s*0/);
  });

  it('semana vazia explica o que falta, e uma falha deixa tentar de novo', async () => {
    report = { ...base(), totalSeconds: 0, categories: [] };
    expect((await mountTab()).text()).toContain('Nenhuma distração vista');
    http.get.mockRejectedValue(new Error('fora do ar'));
    const w = await mountTab();
    expect(w.text()).toContain('Não foi possível ler agora');
    expect(w.text()).not.toContain('O que o Guardião fez');
    http.get.mockImplementation(async (url: string) => (url.includes('history') ? [] : base()));
    await w.find('.evo-retry').trigger('click');
    await flushPromises();
    expect(w.text()).toContain('1 h 30 min');
  });

  it('cria a regra sugerida em 1 clique, sem mandar o motivo, e a ideia sai da tela', async () => {
    const w = await mountTab();
    http.post.mockImplementation(async (_url: string, body: object) => {
      report = { ...base(), suggestion: null };
      return { _id: 'r1', enabled: true, ...body };
    });
    const input = w.find('.question input');
    expect((input.element as HTMLInputElement).value).toBe('O que eu vim fazer aqui?');
    await input.setValue(' Vale a pena agora? ');
    await w.find('[aria-label="Sugestão de regra"] button').trigger('click');
    await flushPromises();
    const { reason: _reason, ...rule } = suggestion!;
    expect(http.post.mock.calls[0]?.[1]).toEqual({
      ...rule,
      action: { type: 'show-intention', message: 'Vale a pena agora?' },
    });
    expect(w.find('[aria-label="Sugestão de regra"]').exists()).toBe(false);
    expect(w.find('[role="status"]').text()).toContain('criada');
    expect(useMonitoring().ifThenRules.value).toHaveLength(1);
  });

  it('se a regra não for criada, a ideia fica e o motivo aparece', async () => {
    const w = await mountTab();
    http.post.mockRejectedValue(new ApiError('400', 400, null, false, 'Limite de regras.'));
    await w.find('[aria-label="Sugestão de regra"] button').trigger('click');
    await flushPromises();
    expect(w.find('[role="status"]').text()).toBe('Limite de regras.');
    expect(w.find('[aria-label="Sugestão de regra"]').exists()).toBe(true);
  });

  it('o histórico diz o que houve e por quê, 6 de cada vez', async () => {
    history = [
      item('1'),
      item('2', { status: 'snoozed' }),
      item('3', { status: 'bypassed', title: 'Bloqueio suave no foco', message: 'Fonte: Jogos' }),
      item('4', { status: 'dismissed' }),
      item('5', { status: 'dismissed', triggerType: 'dopamine-quota' }),
      item('6', { status: 'pending' }),
      item('7', {
        triggerType: 'focus-contract',
        title: 'Contrato de foco: emergência',
        message: 'Ligação',
      }),
      ...['8', '9', '10'].map((id) => item(id)),
    ];
    const w = await mountTab();
    const rows = () => w.findAll('.history li');
    expect(
      rows()
        .slice(0, 6)
        .map((r) => r.find('strong').text()),
    ).toEqual([
      'Você voltou para a tarefa',
      'Você pediu mais 5 minutos',
      'Você deixou passar',
      'Você fechou ou não respondeu',
      'Avisou que a cota estava perto',
      'Deixou um aviso no app',
    ]);
    expect(rows()[2]!.text()).toContain('Bloqueio suave no foco (Fonte: Jogos)');
    expect(rows()).toHaveLength(6);
    await w.find('.link').trigger('click');
    expect(rows()).toHaveLength(10);
    expect(rows()[6]!.text()).toMatch(/Contrato de foco: emergência\s*Ligação$/);
  });
});
