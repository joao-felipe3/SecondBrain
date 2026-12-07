import { describe, expect, it } from 'vitest';
import { defineComponent, h } from 'vue';
import { mount } from '@vue/test-utils';
import PlanResearchPanel from '~/features/projects/components/PlanResearchPanel.vue';

const Btn = defineComponent({
  props: ['loading', 'disabled', 'variant', 'size'],
  setup:
    (props, { slots, attrs }) =>
    () =>
      h('button', { ...attrs, disabled: !!props.disabled }, slots.default?.()),
});
const research = {
  method: '**1. Método**\n* **Ordem:** input primeiro',
  sources: [{ title: 'exemplo.com', url: 'https://exemplo.com' }],
  cached: false,
};
const make = (extra: Record<string, unknown> = {}) =>
  mount(PlanResearchPanel, {
    props: { research, researching: false, error: '', modelValue: true, ...extra },
    global: { stubs: { 'v-btn': Btn } },
  });

describe('PlanResearchPanel: ocultar a pesquisa', () => {
  it('Ocultar esconde o texto e as fontes, mas mantém a escolha de usar na WBS', async () => {
    const w = make();
    expect(w.find('[data-testid="research-text"]').exists()).toBe(true);
    await w.find('[data-testid="research-toggle"]').trigger('click');
    expect(w.find('[data-testid="research-text"]').exists()).toBe(false);
    expect(w.find('.research-sources').exists()).toBe(false);
    expect(w.find('[data-testid="research-use"]').exists()).toBe(true);
    expect(w.find('[data-testid="research-toggle"]').text()).toBe('Mostrar');
    await w.find('[data-testid="research-toggle"]').trigger('click');
    expect(w.find('[data-testid="research-text"]').exists()).toBe(true);
  });

  it('pode começar recolhida e uma pesquisa nova reabre', async () => {
    const w = make({ startCollapsed: true });
    expect(w.find('[data-testid="research-text"]').exists()).toBe(false);
    await w.setProps({ research: { ...research, method: 'Nova pesquisa' } });
    expect(w.find('[data-testid="research-text"]').text()).toContain('Nova pesquisa');
  });

  it('sem pesquisa também dá para ocultar a explicação, e começa recolhido na WBS', async () => {
    const w = make({ research: null });
    expect(w.find('.research-note').exists()).toBe(true);
    await w.find('[data-testid="research-toggle"]').trigger('click');
    expect(w.find('.research-note').exists()).toBe(false);
    expect(w.find('[data-testid="research-run"]').exists()).toBe(true);
    expect(make({ research: null, startCollapsed: true }).find('.research-note').exists()).toBe(false);
  });
});
