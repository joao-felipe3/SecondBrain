import { describe, it, expect, vi, beforeEach } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import {
  CARD_WIDTH,
  layoutDependencyMap,
  relatedIds,
  unlocksText,
  visibleNodes,
  type DependencyMap,
  type MapNode,
} from '~/features/projects/composables/useDependencyMap';

const api = { get: vi.fn() };
vi.mock('~/composables/api', () => ({ useApi: (url: string) => ({ get: () => api.get(url) }) }));

import { resetPhoneLayout } from '~/composables/ui/usePhoneLayout';
import DependencyMapPage from '~/features/projects/components/pages/DependencyMapPage.vue';

const node = (id: string, over: Partial<MapNode> = {}): MapNode => ({
  id,
  name: id.toUpperCase(),
  hours: 1,
  status: 'ready',
  externalBlockers: [],
  unlocksCount: 0,
  unlocksHours: 0,
  onLongestChain: false,
  ...over,
});
const edge = (from: string, to: string, onLongestChain = false) => ({ from, to, onLongestChain });

describe('layoutDependencyMap', () => {
  it('coloca cada tarefa uma coluna depois da predecessora mais à direita', () => {
    // a → b → d ; a → c ; e solta
    const layout = layoutDependencyMap(
      [node('a'), node('e'), node('b'), node('c'), node('d')],
      [edge('a', 'b'), edge('a', 'c'), edge('b', 'd')],
    );
    const col = Object.fromEntries(layout.nodes.map((n) => [n.id, n.column]));
    expect(col).toEqual({ a: 0, e: 0, b: 1, c: 1, d: 2 });
    expect(layout.columns).toBe(3);
    expect(layout.edges).toHaveLength(3);
    // ninguém se sobrepõe
    const spots = new Set(layout.nodes.map((n) => `${n.x},${n.y}`));
    expect(spots.size).toBe(5);
    expect(layout.width).toBeGreaterThan(3 * CARD_WIDTH);
  });

  it('ignora arestas para nós escondidos e arestas "para trás" (ciclo)', () => {
    const layout = layoutDependencyMap(
      [node('a'), node('b')],
      [edge('a', 'b'), edge('b', 'a'), edge('x', 'a')],
    );
    expect(layout.nodes.map((n) => n.column)).toEqual([0, 1]);
    expect(layout.edges).toHaveLength(2);
  });

  it('mapa vazio', () => {
    expect(layoutDependencyMap([], [])).toMatchObject({ columns: 0, nodes: [], edges: [] });
  });
});

describe('useDependencyMap', () => {
  it('esconde concluídas, a menos que a onda inteira esteja concluída', () => {
    const map = { nodes: [node('a', { status: 'done' }), node('b')] } as DependencyMap;
    expect(visibleNodes(map, false).map((n) => n.id)).toEqual(['b']);
    expect(visibleNodes(map, true)).toHaveLength(2);
    const allDone = { nodes: [node('a', { status: 'done' })] } as DependencyMap;
    expect(visibleNodes(allDone, false)).toHaveLength(1);
  });

  it('relatedIds: ancestrais e descendentes', () => {
    const edges = [edge('a', 'b'), edge('b', 'c'), edge('x', 'y')];
    expect([...relatedIds('b', edges)].sort()).toEqual(['a', 'b', 'c']);
  });

  it('texto do que a tarefa libera', () => {
    expect(unlocksText(node('a', { unlocksCount: 3, unlocksHours: 4.5 }))).toBe(
      'Libera 3 tarefas (4,5h)',
    );
    expect(unlocksText(node('a'))).toBe('Nenhuma tarefa da onda depende dela');
  });
});

describe('Mapa de Dependências (página)', () => {
  beforeEach(() => api.get.mockReset());

  const map: DependencyMap = {
    nodes: [
      node('a', { name: 'Tons básicos', unlocksCount: 1, unlocksHours: 2, onLongestChain: true }),
      node('b', { name: 'Ditado de tons', status: 'blocked', hours: 2, onLongestChain: true }),
    ],
    edges: [edge('a', 'b', true)],
    totals: { tasks: 2, doneTasks: 0, openHours: 3, readyCount: 1 },
    bottlenecks: [{ id: 'a', name: 'Tons básicos', unlocksCount: 1, unlocksHours: 2 }],
    longestChain: { taskIds: ['a', 'b'], hours: 3 },
    cycleEdges: 0,
  };

  it('mostra as ondas, o resumo e o detalhe da tarefa clicada', async () => {
    api.get.mockResolvedValue({
      data: {
        waves: [
          {
            waveNumber: 1,
            label: 'Onda 1',
            status: 'completed',
            isCurrent: false,
            map: { ...map, nodes: [] },
          },
          { waveNumber: 2, label: 'Onda 2', status: 'active', isCurrent: true, map },
        ],
        defaultWave: 2,
      },
    });
    const wrapper = mount(DependencyMapPage, { props: { project: { _id: 'p1' } } });
    await flushPromises();

    expect(api.get).toHaveBeenCalledWith('/projects/p1/dependency-map');
    expect(wrapper.find('.wave-tab.is-active').text()).toContain('Onda 2');
    expect(wrapper.find('.stat-line').text()).toBe('Tons básicos');
    expect(wrapper.findAll('.task-card')).toHaveLength(2);
    expect(wrapper.findAll('.depmap-edge.is-chain')).toHaveLength(1);

    await wrapper.findAll('.task-card')[1]!.trigger('click');
    const detail = wrapper.find('.depmap-detail');
    expect(detail.text()).toContain('Ditado de tons');
    expect(detail.text()).toContain('Espera: Tons básicos');
  });

  it('no celular troca o mapa por uma lista em passos, com o que cada tarefa espera', async () => {
    resetPhoneLayout();
    vi.stubGlobal('matchMedia', () => ({
      matches: true,
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    api.get.mockResolvedValue({
      data: {
        waves: [{ waveNumber: 1, label: 'Onda 1', status: 'active', isCurrent: true, map }],
        defaultWave: 1,
      },
    });
    const wrapper = mount(DependencyMapPage, { props: { project: { _id: 'p1' } } });
    await flushPromises();

    expect(wrapper.find('.depmap-board').exists()).toBe(false);
    expect(wrapper.findAll('.step-title').map((t) => t.text())).toEqual([
      'Primeiro',
      'Depois · passo 2',
    ]);
    expect(wrapper.find('.task-waits').text()).toBe('Espera: Tons básicos');
    // o resumo vira uma placa, sem repetir o primeiro cartão
    expect(wrapper.findAll('.book-plate dt').map((t) => t.text())).toEqual([
      'liberadas agora',
      'abertas',
      'horas abertas',
    ]);
    expect(wrapper.findAll('.depmap-summary .stat')).toHaveLength(2);
    vi.unstubAllGlobals();
    resetPhoneLayout();
  });

  it('sem micro-tarefas, orienta a detalhar uma onda', async () => {
    api.get.mockResolvedValue({ data: { waves: [], defaultWave: null } });
    const wrapper = mount(DependencyMapPage, { props: { project: { _id: 'p1' } } });
    await flushPromises();
    expect(wrapper.text()).toContain('Detalhe uma onda');
  });
});
