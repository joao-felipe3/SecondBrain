import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { enableAutoUnmount, mount } from '@vue/test-utils';
import WBSTreeVisualization from '~/features/projects/components/visualization/WBSTreeVisualization.vue';

type Series = { zoom?: number };
/** guarda a opção juntando as mudanças, como o gráfico faz */
const chart = vi.hoisted(() => {
  const state = {
    series: {} as { zoom?: number },
    handlers: {} as Record<string, (params: unknown) => void>,
  };
  return {
    state,
    api: {
      setOption: vi.fn(({ series }: { series: { zoom?: number }[] }, replace = false) => {
        state.series = replace ? { ...series[0] } : { ...state.series, ...series[0] };
      }),
      getOption: () => ({ series: [state.series] }),
      on: (name: string, handler: (params: unknown) => void) => void (state.handlers[name] = handler),
      resize: vi.fn(),
      dispose: vi.fn(),
    },
  };
});
vi.mock('echarts/core', () => ({ init: () => chart.api, use: vi.fn() }));
vi.mock('echarts/charts', () => ({ TreeChart: {} }));
vi.mock('echarts/components', () => ({ TooltipComponent: {} }));
vi.mock('echarts/renderers', () => ({ CanvasRenderer: {} }));

enableAutoUnmount(afterEach);

const leaf = (name: string) => ({
  node: { name, level: 2, estimatedHours: 4 },
  path: name,
  level: 2,
  generatedTasks: [{ name: 'Ler', pomodorosPlanned: 2 }],
});
const open = () => {
  const w = mount(WBSTreeVisualization, {
    props: { leafNodes: [leaf('A'), leaf('B')], currentIndex: 0 },
    global: {
      stubs: {
        'v-btn': { props: ['disabled'], template: '<button :disabled="disabled"><slot /></button>' },
      },
    },
  });
  const button = (label: string) => w.find<HTMLButtonElement>(`[aria-label="${label}"]`);
  const shown = () => w.find('.map-zoom-value').text();
  const drawn = () => (chart.state.series as Series).zoom;
  return { w, button, shown, drawn };
};

describe('Mapa da EAP: zoom', () => {
  beforeEach(() => {
    chart.state.series = {};
    chart.api.setOption.mockClear();
  });

  it('os botões aproximam e afastam o desenho junto com o número', async () => {
    const { button, shown, drawn } = open();
    expect([shown(), drawn()]).toEqual(['100%', 1]);

    await button('Aproximar').trigger('click');
    expect([shown(), drawn()]).toEqual(['120%', 1.2]);
    await button('Afastar').trigger('click');
    await button('Afastar').trigger('click');
    expect([shown(), drawn()]).toEqual(['80%', 0.8]);
  });

  it('para em 200% e em 50%, e o botão desliga', async () => {
    const { button, shown, drawn } = open();
    for (let i = 0; i < 8; i++) await button('Aproximar').trigger('click');
    expect([shown(), drawn()]).toEqual(['200%', 2]);
    expect(button('Aproximar').element.disabled).toBe(true);

    for (let i = 0; i < 12; i++) await button('Afastar').trigger('click');
    expect([shown(), drawn()]).toEqual(['50%', 0.5]);
    expect(button('Afastar').element.disabled).toBe(true);
  });

  it('os botões continuam de onde a roda do mouse parou', async () => {
    const { w, button, shown, drawn } = open();
    chart.state.series.zoom = 1.5;
    chart.state.handlers.treeroam!({});
    await w.vm.$nextTick();
    expect(shown()).toBe('150%');

    await button('Aproximar').trigger('click');
    expect(drawn()).toBe(1.7);
  });

  it('trocar de pacote mantém o zoom, e centralizar volta a 100%', async () => {
    const { w, button, shown, drawn } = open();
    await button('Aproximar').trigger('click');
    await w.setProps({ currentIndex: 1 });
    expect([shown(), drawn()]).toEqual(['120%', 1.2]);

    await button('Centralizar').trigger('click');
    expect([shown(), drawn()]).toEqual(['100%', 1]);
  });
});
