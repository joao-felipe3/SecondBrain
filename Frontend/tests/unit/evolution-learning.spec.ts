import { describe, it, expect } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, ref } from 'vue';
import EvolutionPanel from '~/features/evolution/components/EvolutionPanel.vue';
import LearningPanel from '~/features/evolution/components/LearningPanel.vue';
import { provideLearning } from '~/features/evolution/composables/useLearning';

/** A tela em miniatura: um gráfico sem dados que bastem e o painel que junta os que esperam. */
const screen = (phone: boolean, unknown = ref('Com 10, o gráfico aparece.')) =>
  defineComponent({
    components: { EvolutionPanel, LearningPanel },
    setup: () => ({ unknown, waiting: provideLearning(() => phone) }),
    template: `
      <EvolutionPanel title="Estou prevendo melhor?" state="ready" :unknown="unknown"
        :progress="{ have: 3, need: 10, label: 'tarefas' }">gráfico</EvolutionPanel>
      <LearningPanel :items="waiting" />`,
  });

const titles = (wrapper: ReturnType<typeof mount>) => wrapper.findAll('h2').map((h) => h.text());

describe('os gráficos que ainda esperam dados', () => {
  it('no celular viram uma linha do "Ainda aprendendo", com o quanto falta', async () => {
    const wrapper = mount(screen(true));
    await wrapper.vm.$nextTick();
    expect(titles(wrapper)).toEqual(['Ainda aprendendo']);
    expect(wrapper.find('li strong').text()).toBe('Estou prevendo melhor?');
    expect(wrapper.find('li small').text()).toBe('3 de 10 tarefas');
    wrapper.unmount();
  });

  it('quando os dados chegam, o gráfico volta e a lista some', async () => {
    const unknown = ref('Com 10, o gráfico aparece.');
    const wrapper = mount(screen(true, unknown));
    await wrapper.vm.$nextTick();
    unknown.value = '';
    await wrapper.vm.$nextTick();
    await wrapper.vm.$nextTick();
    expect(titles(wrapper)).toEqual(['Estou prevendo melhor?']);
    expect(wrapper.text()).toContain('gráfico');
    wrapper.unmount();
  });

  it('no computador cada painel continua no lugar', () => {
    const wrapper = mount(screen(false));
    expect(titles(wrapper)).toEqual(['Estou prevendo melhor?']);
    expect(wrapper.find('.evo-unknown').exists()).toBe(true);
    wrapper.unmount();
  });
});
