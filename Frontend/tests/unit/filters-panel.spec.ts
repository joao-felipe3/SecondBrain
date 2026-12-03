import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import FiltersPanel from '~/features/tasks/components/widgets/FiltersPanel.vue';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';

vi.mock('~/components/ui/svg/Button.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      props: ['label'],
      setup: (props) => () => h('button', { class: 'clear-btn', type: 'button' }, props.label),
    }),
  };
});
vi.mock('~/components/ui/panels/WoodPanel.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      setup:
        (_p, { slots }) =>
        () =>
          h('div', slots.default?.()),
    }),
  };
});

// v-select simplificado: um <select> que mostra os itens e avisa a mudança
const Select = defineComponent({
  props: ['modelValue', 'items'],
  emits: ['update:modelValue'],
  setup:
    (props, { emit }) =>
    () =>
      h(
        'select',
        {
          value: props.modelValue,
          onChange: (e: Event) => emit('update:modelValue', (e.target as HTMLSelectElement).value),
        },
        (props.items as any[]).map((item) => h('option', { value: item.value }, item.title)),
      ),
});

let wrapper: VueWrapper | null = null;
const mountPanel = (props: Record<string, unknown> = {}) => {
  wrapper = mount(FiltersPanel, {
    props: { projects: [{ _id: 'p1', name: 'Chinês' }], variant: 'plain', ...props },
    global: { components: { VSelect: Select } },
  });
  return wrapper;
};
const selectAt = (w: VueWrapper, label: string) => {
  const group = w.findAll('.filter-group').find((g) => g.find('.filter-label').text() === label)!;
  return group.find('select');
};
const choose = async (w: VueWrapper, label: string, value: string) => {
  const select = selectAt(w, label);
  (select.element as HTMLSelectElement).value = value;
  await select.trigger('change');
};

beforeEach(() => resetExtraTaskFilters());
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  resetExtraTaskFilters();
});

describe('FiltersPanel', () => {
  it('mostra os filtros antigos e os novos, e a ordenação', () => {
    const w = mountPanel();
    expect(w.findAll('.filter-label').map((l) => l.text())).toEqual([
      'Projeto',
      'Tipo',
      'Prioridade',
      'Status',
      'Dificuldade',
      'Prazo',
      'Ordenar por',
    ]);
    expect(
      selectAt(w, 'Prazo')
        .findAll('option')
        .map((o) => o.text()),
    ).toEqual(['Qualquer', 'Atrasadas', 'Vencem hoje', 'Próximos 7 dias', 'Sem prazo']);
  });

  it('os filtros antigos continuam avisando o mural por eventos', async () => {
    const w = mountPanel();
    await choose(w, 'Prioridade', 'high');
    expect(w.emitted('update:priorityFilter')!.at(-1)).toEqual(['high']);
    await choose(w, 'Projeto', 'p1');
    expect(w.emitted('update:projectFilter')!.at(-1)).toEqual(['p1']);
  });

  it('os filtros novos gravam no estado compartilhado', async () => {
    const w = mountPanel();
    const { state, activeExtraCount } = useTaskFilterState();
    await choose(w, 'Status', 'doing');
    await choose(w, 'Dificuldade', 'hard');
    await choose(w, 'Prazo', 'week');
    expect([state.statusFilter, state.difficultyFilter, state.dueFilter]).toEqual([
      'doing',
      'hard',
      'week',
    ]);
    expect(activeExtraCount.value).toBe(3);
  });

  it('o botão de direção só vale com uma chave de ordenação e alterna crescente e decrescente', async () => {
    const w = mountPanel();
    const { state } = useTaskFilterState();
    const direction = w.find('.sort-direction');
    expect(direction.attributes('disabled')).toBeDefined();

    await choose(w, 'Ordenar por', 'deadline');
    expect(state.sortKey).toBe('deadline');
    expect(w.find('.sort-direction').attributes('disabled')).toBeUndefined();
    expect(w.find('.sort-direction').text()).toBe('↑');

    await w.find('.sort-direction').trigger('click');
    expect(state.sortDirection).toBe('desc');
    expect(w.find('.sort-direction').text()).toBe('↓');
    expect(w.find('.sort-direction').attributes('aria-label')).toBe('Ordem decrescente');

    await w.find('.sort-direction').trigger('click');
    expect(state.sortDirection).toBe('asc');
    expect(w.find('.sort-direction').text()).toBe('↑');
  });

  it('Limpar zera os antigos (por evento) e os novos, inclusive a ordenação', async () => {
    const w = mountPanel({ projectFilter: 'p1', typeFilter: 'habit', priorityFilter: 'high' });
    const { state } = useTaskFilterState();
    state.statusFilter = 'doing';
    state.dueFilter = 'overdue';
    state.sortKey = 'priority';
    state.sortDirection = 'desc';

    await w.find('.clear-btn').trigger('click');
    expect(w.emitted('update:projectFilter')!.at(-1)).toEqual(['']);
    expect(w.emitted('update:typeFilter')!.at(-1)).toEqual(['']);
    expect(w.emitted('update:priorityFilter')!.at(-1)).toEqual(['']);
    expect([state.statusFilter, state.dueFilter, state.sortKey, state.sortDirection]).toEqual([
      '',
      '',
      '',
      'asc',
    ]);
  });
});
