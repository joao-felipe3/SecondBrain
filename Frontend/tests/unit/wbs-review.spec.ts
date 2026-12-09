import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import WbsReviewPanel from '~/features/projects/components/WbsReviewPanel.vue';
import {
  insertAt,
  removeAt,
  renameAt,
  reviewBudget,
  reviewValidation,
  setHoursAt,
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
    expect(nodes[0]!.estimatedHours).toBe(20);
    expect(original[0]!.children).toHaveLength(2);
  });

  it('não deixa uma entrega sem pacotes, mas deixa recusar a entrega inteira', () => {
    expect(removeAt(tree(), [1, 0]).removed).toBeNull();
    expect(removeAt(tree(), [1]).removed?.name).toBe('Aprendizado');
  });

  it('desfazer devolve o pacote ao mesmo lugar, com as horas de volta', () => {
    const { nodes, removed } = removeAt(tree(), [0, 0]);
    const back = insertAt(nodes, [0, 0], removed!);
    expect(back[0]!.children?.map((c) => c.name)).toEqual(['Busca', 'Lógica']);
    expect(back[0]!.estimatedHours).toBe(60);
  });

  it('renomear ignora texto vazio', () => {
    expect(renameAt(tree(), [0], '  Base  ')[0]!.name).toBe('Base');
    const same = tree();
    expect(renameAt(same, [0], '   ')).toBe(same);
  });
});

describe('ajuste de horas na revisão', () => {
  const budget = {
    budgetHours: 90,
    totalLeafHours: 90,
    overBudget: false,
    underBudget: false,
    deltaHours: 0,
    utilizationPct: 100,
    weeklyHours: 10,
  };

  it('muda a folha, recalcula a entrega e não mexe no original', () => {
    const original = tree();
    const nodes = setHoursAt(original, [0, 1], 32.46);
    expect(nodes[0]!.children?.[1]!.estimatedHours).toBe(32.5);
    expect(nodes[0]!.estimatedHours).toBe(72.5);
    expect(original[0]!.children?.[1]!.estimatedHours).toBe(20);
  });

  it('ignora zero, texto, o mesmo valor e as entregas', () => {
    const same = tree();
    for (const hours of [0, -3, Number.NaN, 20]) expect(setHoursAt(same, [0, 1], hours)).toBe(same);
    expect(setHoursAt(same, [0], 50)).toBe(same);
  });

  it('o aviso 8/80 acompanha as folhas', () => {
    expect(reviewValidation(tree()).valid).toBe(true);
    const nodes = setHoursAt(setHoursAt(tree(), [0, 0], 81), [0, 1], 4);
    expect(reviewValidation(nodes).violations.map((v) => v.nodeName)).toEqual(['Busca', 'Lógica']);
    expect(reviewValidation(removeAt(nodes, [0, 0]).nodes).violations).toHaveLength(1);
  });

  it('o orçamento acompanha a árvore revisada', () => {
    expect(reviewBudget(setHoursAt(tree(), [1, 0], 40), budget)).toMatchObject({
      totalLeafHours: 100,
      overBudget: true,
      underBudget: false,
      deltaHours: 10,
      utilizationPct: 111.1,
      weeklyHours: 10,
    });
    expect(reviewBudget(removeAt(tree(), [1]).nodes, budget)).toMatchObject({
      totalLeafHours: 60,
      overBudget: false,
      underBudget: true,
    });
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

  it('as descrições ficam escondidas até o usuário pedir', async () => {
    const nodes = tree();
    nodes[0]!.children![0]!.description = 'Estudo de busca em largura';
    const wrapper = mountPanel(nodes);
    expect(wrapper.text()).not.toContain('Estudo de busca em largura');
    await wrapper.find('[data-testid="wbs-show-desc"]').setValue(true);
    expect(wrapper.text()).toContain('Estudo de busca em largura');
  });

  it('recolher uma entrega esconde os pacotes dela, e recolher tudo alterna', async () => {
    const wrapper = mountPanel(tree());
    const rows = () => wrapper.findAll('[data-testid="wbs-row"]').length;
    expect(rows()).toBe(5);

    await wrapper.findAll('[data-testid="wbs-fold"]')[0]!.trigger('click');
    expect(rows()).toBe(3); // Fundamentos (recolhida), Aprendizado e Redes
    expect(wrapper.text()).not.toContain('Busca');

    await wrapper.find('[data-testid="wbs-collapse-all"]').trigger('click');
    expect(rows()).toBe(2); // só as entregas
    expect(wrapper.find('[data-testid="wbs-collapse-all"]').text()).toBe('Expandir tudo');

    await wrapper.find('[data-testid="wbs-collapse-all"]').trigger('click');
    expect(rows()).toBe(5);
  });

  it('recusar emite a árvore sem o pacote; o último do grupo fica bloqueado', async () => {
    const wrapper = mountPanel(tree());
    const buttons = wrapper.findAll('[data-testid="wbs-reject"]');
    // linhas: Fundamentos, Busca, Lógica, Aprendizado, Redes
    expect(buttons[4]!.attributes('disabled')).toBeDefined();
    await buttons[1]!.trigger('click');
    const emitted = wrapper.emitted('update:nodes')![0]![0] as WBSNodeUI[];
    expect(emitted[0]!.children?.map((c) => c.name)).toEqual(['Lógica']);
  });

  it('só as folhas têm horas editáveis; Enter emite a árvore nova e Esc não emite', async () => {
    const wrapper = mountPanel(tree());
    const hours = () => wrapper.findAll('[data-testid="wbs-hours"]');
    expect(hours()).toHaveLength(3);

    await hours()[0]!.trigger('click');
    await wrapper.find('.review-edit-hours').trigger('keydown', { key: 'Escape' });
    expect(wrapper.emitted('update:nodes')).toBeUndefined();

    await hours()[0]!.trigger('click');
    const input = wrapper.find('.review-edit-hours');
    await input.setValue('50');
    await input.trigger('keydown', { key: 'Enter' });
    const emitted = wrapper.emitted('update:nodes')![0]![0] as WBSNodeUI[];
    expect(emitted[0]!.estimatedHours).toBe(70);
  });

  it('renomear por clique e Enter emite o novo nome', async () => {
    const wrapper = mountPanel(tree());
    await wrapper.findAll('.review-name')[1]!.trigger('click');
    const input = wrapper.find('.review-edit');
    await input.setValue('Busca informada');
    await input.trigger('keydown', { key: 'Enter' });
    const emitted = wrapper.emitted('update:nodes')![0]![0] as WBSNodeUI[];
    expect(emitted[0]!.children?.[0]!.name).toBe('Busca informada');
  });
});
