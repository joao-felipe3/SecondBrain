import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, shallowMount } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import TasksMural from '~/features/tasks/components/page/TasksMural.vue';
import MuralFilterSummary from '~/features/tasks/components/page/MuralFilterSummary.vue';
import { describeActiveFilters } from '~/composables/utils/taskFilterOptions';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import { useProjectStore } from '~/stores/project';
import { useTaskStore } from '~/stores/task';

const http = vi.hoisted(() => ({
  get: vi.fn().mockResolvedValue([]),
  post: vi.fn().mockResolvedValue({}),
  patch: vi.fn().mockResolvedValue({}),
  remove: vi.fn().mockResolvedValue({}),
}));
vi.mock('~/composables/useApiFetch', () => ({ useApiFetch: () => http }));
vi.mock('vue-router', () => ({
  useRoute: () => ({ query: {} }),
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

describe('describeActiveFilters', () => {
  const projects = [{ _id: 'p1', name: 'Chinês' }];

  it('sem filtro (ou só espaços na busca) não diz nada', () => {
    expect(describeActiveFilters({}, projects)).toEqual([]);
    expect(describeActiveFilters({ searchQuery: '  ', dueFilter: '' }, projects)).toEqual([]);
  });

  it('diz cada filtro pelo nome que aparece na gaveta', () => {
    expect(
      describeActiveFilters(
        {
          searchQuery: ' tons ',
          dueFilter: 'overdue',
          projectFilter: 'p1',
          typeFilter: 'habit',
          statusFilter: 'doing',
          priorityFilter: 'medium',
          difficultyFilter: 'medium',
        },
        projects,
      ),
    ).toEqual([
      '“tons”',
      'Atrasadas',
      'Projeto Chinês',
      'Hábito',
      'Em andamento',
      'Prioridade média',
      'Dificuldade média',
    ]);
  });

  it('projeto que ainda não carregou não mostra o id', () => {
    expect(describeActiveFilters({ projectFilter: 'xyz' }, projects)).toEqual(['Projeto escolhido']);
  });
});

describe('placa do mural', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    resetExtraTaskFilters();
    vi.spyOn(useTaskStore(), 'loadTasks').mockResolvedValue(undefined as any);
    vi.spyOn(useTaskStore(), 'loadHabitsDashboard').mockResolvedValue(undefined as any);
    vi.spyOn(useProjectStore(), 'loadProjects').mockResolvedValue(undefined as any);
    vi.spyOn(useProjectStore(), 'ensureRoutineProject').mockResolvedValue(undefined as any);
    Object.assign(window, { innerWidth: 1600, innerHeight: 900 });
  });

  const open = async () => {
    const w = shallowMount(TasksMural, {
      global: {
        stubs: {
          'v-app': { template: '<div><slot /></div>' },
          MuralFilterSummary: false,
          transition: false,
        },
      },
    });
    await flushPromises();
    return w;
  };

  it('a lupa fica na placa e abre a gaveta', async () => {
    const w = await open();
    expect(w.find('.filter-drawer').exists()).toBe(false);
    await w.find('.mural-sign .sign-filters').trigger('click');
    expect(w.find('.filter-drawer').exists()).toBe(true);
    w.unmount();
  });

  it('com filtro ligado, diz o que mostra no lugar do livro-caixa; limpar volta ao resumo e guarda a ordem', async () => {
    const w = await open();
    expect(w.find('.sign-ledger').exists()).toBe(true);
    const { state } = useTaskFilterState();
    state.dueFilter = 'overdue';
    state.sortKey = 'deadline';
    await w.vm.$nextTick();
    expect(w.find('.sign-ledger').exists()).toBe(false);
    expect(w.findComponent(MuralFilterSummary).text()).toContain('Mostrando: Atrasadas');
    expect(w.find('.sign-filters').classes()).toContain('has-active');

    await w.find('.summary-clear').trigger('click');
    expect(state.dueFilter).toBe('');
    expect(state.sortKey).toBe('deadline');
    expect(w.find('.sign-ledger').exists()).toBe(true);
    w.unmount();
  });
});
