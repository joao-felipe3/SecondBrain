import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import FiltersPanel from '~/features/tasks/components/widgets/FiltersPanel.vue';
import { resetSettingsState } from '~/composables/useSettings';
import { flushPromises } from '@vue/test-utils';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';

const http = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn(), post: vi.fn() }));
const confirm = vi.hoisted(() => ({ askConfirm: vi.fn() }));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('~/composables/ui/useConfirm', () => confirm);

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

beforeEach(() => {
  resetExtraTaskFilters();
  resetSettingsState();
  http.get.mockReset().mockResolvedValue({ savedViews: [] });
  http.patch.mockReset().mockImplementation(async (_u: string, body: any) => ({ ...body }));
  confirm.askConfirm.mockReset().mockResolvedValue(true);
});
afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  resetExtraTaskFilters();
});

describe('FiltersPanel', () => {
  it('mostra os filtros antigos e os novos, e a ordenação', () => {
    const w = mountPanel();
    expect(w.findAll('.filter-label').map((l) => l.text())).toEqual([
      'Buscar',
      'Visões',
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

  describe('visões salvas', () => {
    const typeName = async (w: VueWrapper, name: string) => {
      await w.find('.view-name').setValue(name);
    };
    const click = async (w: VueWrapper, text: string) => {
      await w
        .findAll('.view-btn')
        .find((b) => b.text() === text)!
        .trigger('click');
      await flushPromises();
    };

    it('lista as três de fábrica e aplica uma por cima dos filtros que estavam ligados', async () => {
      const w = mountPanel({ projectFilter: 'p1', priorityFilter: 'high' });
      await flushPromises();
      expect(
        selectAt(w, 'Visões')
          .findAll('option')
          .map((o) => o.text()),
      ).toEqual(['Nenhuma', '★ Hoje', '★ Esta semana', '★ Backlog']);
      const { state } = useTaskFilterState();
      state.difficultyFilter = 'hard';

      await choose(w, 'Visões', 'factory:backlog');
      expect([state.dueFilter, state.statusFilter, state.difficultyFilter]).toEqual([
        'none',
        'todo',
        '',
      ]);
      expect([state.sortKey, state.sortDirection]).toEqual(['created', 'asc']);
      expect(w.emitted('update:projectFilter')!.at(-1)).toEqual(['']);
      expect(w.emitted('update:priorityFilter')!.at(-1)).toEqual(['']);
    });

    it('salva o que está ligado como visão do usuário e já a seleciona', async () => {
      const w = mountPanel();
      await flushPromises();
      await choose(w, 'Prazo', 'week');
      await choose(w, 'Ordenar por', 'priority');
      await typeName(w, 'Foco da semana');
      await click(w, 'Salvar');

      const saved = http.patch.mock.calls.at(-1)![1].savedViews[0];
      expect(saved).toMatchObject({
        name: 'Foco da semana',
        filters: { dueFilter: 'week' },
        sort: { key: 'priority', direction: 'asc' },
      });
      expect(w.find('.view-message').text()).toBe('Visão salva.');
      expect((selectAt(w, 'Visões').element as HTMLSelectElement).value).toBe(saved.id);
      expect(w.findAll('.view-btn').map((b) => b.text())).toEqual(['Salvar', 'Renomear', 'Apagar']);
    });

    it('mostra o erro de nome sem salvar', async () => {
      const w = mountPanel();
      await flushPromises();
      await click(w, 'Salvar');
      expect(w.find('.view-message').text()).toBe('Dê um nome à visão.');
      await typeName(w, 'Hoje');
      await click(w, 'Salvar');
      expect(w.find('.view-message').text()).toBe('Já existe uma visão com esse nome.');
      expect(http.patch).not.toHaveBeenCalled();
    });

    it('Renomear e Apagar só existem para visões do usuário', async () => {
      http.get.mockResolvedValue({
        savedViews: [
          {
            id: 'v1',
            name: 'Minha',
            filters: { statusFilter: 'doing' },
            sort: { key: '', direction: 'asc' },
          },
        ],
      });
      const w = mountPanel();
      await flushPromises();
      await choose(w, 'Visões', 'v1');
      expect(w.findAll('.view-btn').map((b) => b.text())).toEqual(['Salvar', 'Renomear', 'Apagar']);
      expect((w.find('.view-name').element as HTMLInputElement).value).toBe('Minha');
      expect(useTaskFilterState().state.statusFilter).toBe('doing');

      // uma visão de fábrica não leva o nome para o campo (ele é só para as do usuário)
      await choose(w, 'Visões', 'factory:today');
      expect(w.findAll('.view-btn').map((b) => b.text())).toEqual(['Salvar']);
      expect((w.find('.view-name').element as HTMLInputElement).value).toBe('');
    });

    it('renomeia a visão selecionada', async () => {
      http.get.mockResolvedValue({
        savedViews: [{ id: 'v1', name: 'Minha', filters: {}, sort: { key: '', direction: 'asc' } }],
      });
      const w = mountPanel();
      await flushPromises();
      await choose(w, 'Visões', 'v1');
      await typeName(w, 'Nova');
      await click(w, 'Renomear');
      expect(http.patch.mock.calls.at(-1)![1].savedViews[0].name).toBe('Nova');
      expect(w.find('.view-message').text()).toBe('Visão renomeada.');
    });

    it('apaga a visão (com confirmação) e volta para "Nenhuma"', async () => {
      http.get.mockResolvedValue({
        savedViews: [{ id: 'v1', name: 'Minha', filters: {}, sort: { key: '', direction: 'asc' } }],
      });
      const w = mountPanel();
      await flushPromises();
      await choose(w, 'Visões', 'v1');

      confirm.askConfirm.mockResolvedValue(false);
      await click(w, 'Apagar');
      expect(http.patch).not.toHaveBeenCalled();
      expect((selectAt(w, 'Visões').element as HTMLSelectElement).value).toBe('v1');

      confirm.askConfirm.mockResolvedValue(true);
      await click(w, 'Apagar');
      expect(http.patch.mock.calls.at(-1)![1].savedViews).toEqual([]);
      expect(w.find('.view-message').text()).toBe('Visão apagada.');
      expect((selectAt(w, 'Visões').element as HTMLSelectElement).value).toBe('');
      expect((w.find('.view-name').element as HTMLInputElement).value).toBe('');
    });
  });
});
