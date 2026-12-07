import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import WbsReviewPanel from '~/features/projects/components/WbsReviewPanel.vue';
import {
  insertAt,
  removeAt,
  renameAt,
  type WBSNodeUI,
} from '~/features/projects/composables/planningTree';

const tree = (): WBSNodeUI[] => [
  {
    name: 'Fundamentos',
    level: 1,
    estimatedHours: 60,
    children: [
      { name: 'Busca', level: 2, estimatedHours: 40, sources: ['aula.pdf, p.3'] },
      { name: 'Lógica', level: 2, estimatedHours: 20 },
    ],
  },
  {
    name: 'Aprendizado',
    level: 1,
    estimatedHours: 30,
    children: [{ name: 'Redes', level: 2, estimatedHours: 30 }],
  },
];

describe('revisão da WBS (funções)', () => {
  it('recusar um pacote recalcula as horas da entrega e não mexe no original', () => {
    const original = tree();
    const { nodes, removed } = removeAt(original, [0, 0]);
    expect(removed?.name).toBe('Busca');
    expect(nodes[0].estimatedHours).toBe(20);
    expect(original[0].children).toHaveLength(2);
  });

  it('não deixa uma entrega sem pacotes, mas deixa recusar a entrega inteira', () => {
    expect(removeAt(tree(), [1, 0]).removed).toBeNull();
    expect(removeAt(tree(), [1]).removed?.name).toBe('Aprendizado');
  });

  it('desfazer devolve o pacote ao mesmo lugar, com as horas de volta', () => {
    const { nodes, removed } = removeAt(tree(), [0, 0]);
    const back = insertAt(nodes, [0, 0], removed!);
    expect(back[0].children?.map((c) => c.name)).toEqual(['Busca', 'Lógica']);
    expect(back[0].estimatedHours).toBe(60);
  });

  it('renomear ignora texto vazio', () => {
    expect(renameAt(tree(), [0], '  Base  ')[0].name).toBe('Base');
    const same = tree();
    expect(renameAt(same, [0], '   ')).toBe(same);
  });
});

const Chip = defineComponent({
  setup:
    (_p, { slots }) =>
    () =>
      h('span', slots.default?.()),
});
const Btn = defineComponent({
  props: ['disabled'],
  setup:
    (props, { slots, attrs }) =>
    () =>
      h('button', { ...attrs, disabled: !!props.disabled }, slots.default?.()),
});
const Spacer = defineComponent({ setup: () => () => h('span') });

function mountPanel(nodes: WBSNodeUI[]) {
  return mount(WbsReviewPanel, {
    props: { nodes },
    global: { stubs: { 'v-chip': Chip, 'v-btn': Btn, 'v-spacer': Spacer } },
  });
}

describe('WbsReviewPanel', () => {
  it('mostra as fontes de cada pacote', () => {
    const wrapper = mountPanel(tree());
    expect(wrapper.findAll('[data-testid="wbs-source"]').map((n) => n.text())).toEqual([
      '📚 aula.pdf, p.3',
    ]);
  });

  it('recusar emite a árvore sem o pacote; o último do grupo fica bloqueado', async () => {
    const wrapper = mountPanel(tree());
    const buttons = wrapper.findAll('[data-testid="wbs-reject"]');
    // linhas: Fundamentos, Busca, Lógica, Aprendizado, Redes
    expect(buttons[4].attributes('disabled')).toBeDefined();
    await buttons[1].trigger('click');
    const emitted = wrapper.emitted('update:nodes')![0][0] as WBSNodeUI[];
    expect(emitted[0].children?.map((c) => c.name)).toEqual(['Lógica']);
  });

  it('renomear por clique e Enter emite o novo nome', async () => {
    const wrapper = mountPanel(tree());
    await wrapper.findAll('.review-name')[1].trigger('click');
    const input = wrapper.find('.review-edit');
    await input.setValue('Busca informada');
    await input.trigger('keydown', { key: 'Enter' });
    const emitted = wrapper.emitted('update:nodes')![0][0] as WBSNodeUI[];
    expect(emitted[0].children?.[0].name).toBe('Busca informada');
  });
});
