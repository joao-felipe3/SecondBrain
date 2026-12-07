import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import {
  barPositions,
  gapText,
  verdictText,
  verdictTone,
  type CalibrationView,
} from '~/features/projects/composables/useCalibration';

const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('~/composables/api', () => ({
  useApi: (url: string) => ({ post: (body?: unknown) => api.post(url, body) }),
}));

import CalibrationDialog from '~/features/projects/components/dialogs/CalibrationDialog.vue';

const view = (over: Partial<CalibrationView> = {}): CalibrationView => ({
  method: 'Quem passa leva de **120 a 320** horas.',
  sources: [
    { title: 'fórum', url: 'https://f.example/x' },
    { title: 'ruim', url: 'javascript:alert(1)' },
  ],
  cached: false,
  estimate: {
    optimisticHours: 120,
    likelyHours: 200,
    pessimisticHours: 320,
    basis: 'relatos de quem prestou o exame',
  },
  plannedHours: 100,
  verdict: 'below',
  expectedHours: 206.7,
  deviationHours: 33.3,
  gapHours: 106.7,
  ...over,
});

describe('calibração: texto e barra', () => {
  it('cada veredito tem frase e tom próprios', () => {
    expect(verdictText('below')).toContain('otimista demais');
    expect(verdictText('above')).toContain('inflado');
    expect(verdictTone('below')).toBe('bad');
    expect(verdictTone('tight')).toBe('warn');
    expect(verdictTone('comfortable')).toBe('good');
  });

  it('a diferença sai em horas, para faltar ou sobrar', () => {
    expect(gapText(106.7)).toBe('faltam cerca de 107h');
    expect(gapText(-43.3)).toBe('sobram cerca de 43h');
    expect(gapText(0.2)).toBe('igual ao esperado');
  });

  it('as marcas ficam dentro da barra e na ordem certa', () => {
    const bar = barPositions(view());
    for (const v of Object.values(bar)) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
    expect(bar.planned).toBeLessThan(bar.start);
    expect(bar.start).toBeLessThan(bar.expected);
    expect(bar.expected).toBeLessThan(bar.end);
  });
});

const Dialog = defineComponent({
  props: ['modelValue'],
  setup:
    (props, { slots }) =>
    () =>
      props.modelValue ? h('div', slots.default?.()) : null,
});
const Plain = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('div', slots.default?.()),
});
const Btn = defineComponent({
  props: ['disabled'],
  setup:
    (props, { slots, attrs }) =>
    () =>
      h('button', { ...attrs, disabled: !!props.disabled }, slots.default?.()),
});
const stubs = {
  'v-dialog': Dialog,
  'v-card': Plain,
  'v-card-title': Plain,
  'v-card-text': Plain,
  'v-card-actions': Plain,
  'v-spacer': Plain,
  'v-progress-circular': Plain,
  'v-btn': Btn,
};

describe('CalibrationDialog', () => {
  const open = async () => {
    const wrapper = mount(CalibrationDialog, {
      props: { projectId: 'p1', modelValue: true },
      global: { stubs },
    });
    await flushPromises();
    return wrapper;
  };
  beforeEach(() => api.post.mockReset());

  it('calibra, mostra faixa, plano, veredito e só links http(s)', async () => {
    api.post.mockResolvedValueOnce({ data: view() });
    const wrapper = await open();
    expect(api.post).not.toHaveBeenCalled();
    await wrapper.find('[data-testid="cal-start"]').trigger('click');
    await flushPromises();

    expect(api.post.mock.calls[0]![0]).toBe('/projects/p1/calibration');
    expect(wrapper.find('[data-testid="cal-verdict"]').text()).toContain('otimista demais');
    expect(wrapper.find('[data-testid="cal-verdict"]').classes()).toContain('is-bad');
    const numbers = wrapper.find('[data-testid="cal-numbers"]').text();
    expect(numbers).toContain('120h');
    expect(numbers).toContain('320h');
    expect(numbers).toContain('206.7h ± 33.3h');
    expect(numbers).toContain('100h');
    expect(numbers).toContain('faltam cerca de 107h');
    expect(wrapper.find('[data-testid="cal-basis"]').text()).toContain('prestou o exame');
    expect(wrapper.findAll('details a')).toHaveLength(1);
    expect(wrapper.find('details').html()).not.toContain('javascript:');
  });

  it('"Revisar o plano com essa calibração" avisa a tela e fecha', async () => {
    api.post.mockResolvedValueOnce({ data: view() });
    const wrapper = await open();
    await wrapper.find('[data-testid="cal-start"]').trigger('click');
    await flushPromises();
    await wrapper.find('[data-testid="cal-review"]').trigger('click');
    expect(wrapper.emitted('review')).toHaveLength(1);
    expect(wrapper.emitted('update:modelValue')!.at(-1)).toEqual([false]);
  });

  it('se a pesquisa falha, mostra a mensagem do servidor e deixa tentar de novo', async () => {
    api.post.mockResolvedValueOnce({ error: { serverMessage: 'Limite de 1 pesquisa por dia.' } });
    const wrapper = await open();
    await wrapper.find('[data-testid="cal-start"]').trigger('click');
    await flushPromises();
    expect(wrapper.find('[data-testid="cal-error"]').text()).toContain('Limite de 1 pesquisa');
    expect(wrapper.find('[data-testid="cal-start"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cal-review"]').exists()).toBe(false);
  });
});
