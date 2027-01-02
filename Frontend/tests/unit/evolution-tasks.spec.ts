// Aba Tarefas da tela Evolução (Fase 17, item 3): previsão contra o real e onde trava.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount, type VueWrapper } from '@vue/test-utils';
import { createPinia } from 'pinia';

const get = vi.hoisted(() => vi.fn());
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ get: () => get(path) }),
  // a loja de tarefas o pede, mas o painel de hábitos só usa o `useApi`
  useApiResource: () => ({}),
}));

import EvolutionRoom from '~/features/evolution/components/EvolutionRoom.vue';
import {
  answerReading,
  closeText,
  estimatePoints,
  estimateReading,
  estimateTip,
  ratioTicks,
  stuckRows,
  type EvolutionTasksView,
} from '~/features/evolution/utils/tasks';

const week = (from: string, to: string, tasks: number, planned: number, actual: number) => ({
  from,
  to,
  tasks,
  close: 0,
  planned,
  actual,
});
const none = { tasks: 0, close: 0, planned: 0, actual: 0 };

const view = (extra: Partial<EvolutionTasksView['estimates']> = {}): EvolutionTasksView => ({
  period: 4,
  until: '2026-12-20',
  needs: { minEstimates: 10, minAnswers: 6 },
  estimates: {
    weeks: [
      week('2026-11-23', '2026-11-29', 4, 100, 150),
      week('2026-11-30', '2026-12-06', 0, 0, 0),
      week('2026-12-07', '2026-12-13', 3, 100, 120),
      week('2026-12-14', '2026-12-20', 5, 100, 90),
    ],
    now: { tasks: 12, close: 3, planned: 300, actual: 360 },
    before: { tasks: 10, close: 1, planned: 100, actual: 160 },
    ...extra,
  },
  stuck: [
    { id: 'unclear', count: 5 },
    { id: 'fatigue', count: 2 },
  ],
  helped: [{ id: 'split', count: 2 }],
});

describe('frases da aba Tarefas', () => {
  it('diz quantas vezes o previsto, e compara só com tarefas bastantes dos dois lados', () => {
    expect(estimateReading(view()).finding).toBe(
      'Somadas, suas tarefas levaram 1,2× o tempo previsto. Nas 4 semanas anteriores, 1,6×.',
    );
    const few = { tasks: 9, close: 9, planned: 100, actual: 160 };
    expect(estimateReading(view({ before: few })).finding).not.toContain('anteriores');
    const exact = { tasks: 12, close: 3, planned: 300, actual: 303 };
    expect(estimateReading(view({ now: exact, before: null })).finding).toBe(
      'Somadas, suas tarefas levaram o tempo previsto.',
    );
    expect(closeText(view())).toBe(
      '3 de 12 tarefas (25%) ficaram perto do previsto, até 25% a mais ou a menos. Antes: 10%.',
    );
  });

  it('abaixo do mínimo, diz quantas faltam', () => {
    const one = estimateReading(view({ now: { ...none, tasks: 1 } }));
    expect(one).toEqual({
      finding: '',
      unknown: 'Você terminou 1 tarefa com previsão e tempo registrado. Com 10, o gráfico aparece.',
    });
    expect(estimateReading(view({ now: none })).unknown).toContain('Nenhuma tarefa');
  });

  it('uma semana sem tarefa terminada não vira zero, e um ano soma blocos de 4 semanas', () => {
    expect(estimatePoints(view()).map(({ ratio }) => ratio)).toEqual([1.5, null, 1.2, 0.9]);
    const long = Array.from({ length: 20 }, () => week('2026-12-14', '2026-12-20', 1, 50, 100));
    const points = estimatePoints(view({ weeks: long }));
    expect(points).toHaveLength(5);
    expect(points[4]).toMatchObject({ tasks: 4, planned: 200, actual: 400, ratio: 2 });
    expect(estimateTip(points[4]!)).toContain('Levou 2× o previsto\nPrevisto: 3h20. Real: 6h40\n4');
  });

  it('o eixo sempre mostra o alvo e cobre o maior valor', () => {
    expect(ratioTicks(1.2)).toEqual([0, 0.5, 1, 1.5, 2]);
    expect(ratioTicks(3.4)).toEqual([0, 1, 2, 3, 4]);
    expect(ratioTicks(12).at(-1)).toBeGreaterThanOrEqual(12);
  });

  it('as conversas: a resposta mais comum, com o mínimo de 6', () => {
    const rows = stuckRows(view());
    expect(answerReading(rows, 6, 'O que mais trava').finding).toBe(
      'O que mais trava: “Não estava claro o que fazer”, 5 de 7 respostas.',
    );
    expect(answerReading(rows.slice(1), 6, '').unknown).toBe(
      'Você já deu 2 respostas. Com 6, o gráfico aparece.',
    );
  });
});

describe('aba Tarefas', () => {
  let wrapper: VueWrapper;
  const button = (text: string) => wrapper.findAll('button').find((b) => b.text() === text)!;

  beforeEach(async () => {
    get.mockReset();
    get.mockImplementation((path: string) =>
      Promise.resolve(
        path.startsWith('/evolution/tasks')
          ? { data: view(), error: null }
          : { data: null, error: new Error('fora do ar') },
      ),
    );
    wrapper = mount(EvolutionRoom, { attachTo: document.body, global: { plugins: [createPinia()] } });
    await flushPromises();
    await button('Tarefas').trigger('click');
    await flushPromises();
  });
  afterEach(() => wrapper.unmount());

  it('lê a sua rota e mostra os dois gráficos ao lado das correções', () => {
    expect(get.mock.calls.flat()).toContain('/evolution/tasks?weeks=12');
    expect(wrapper.findAll('h2').map((h) => h.text())).toEqual([
      'Estou mantendo meus hábitos?',
      'Estou prevendo melhor?',
      'Onde minhas tarefas travam?',
      'Onde eu mais erro a previsão?',
      'O desafio está na medida?',
      'Que tarefas estão fora da medida?',
    ]);
    // as correções não responderam: cada painel falha sozinho
    expect(wrapper.findAll('.evo-retry')).toHaveLength(4);
    expect(wrapper.text()).toContain('até 20 de dezembro');
  });

  it('a linha para na semana vazia, e a tabela mostra um traço nela', () => {
    expect(wrapper.findAll('.mark')).toHaveLength(3);
    expect(wrapper.find('path.line').attributes('d')!.match(/M/g)).toHaveLength(2);
    expect(wrapper.findAll('tbody tr')[1]!.text()).toContain('–');
  });
});
