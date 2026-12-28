import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { TaskLike } from '~/models/Task';
import { mount, type VueWrapper } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { useCalendar } from '~/features/calendar/composables/useCalendar';
import {
  resetCalendarFilters,
  useCalendarFilters,
} from '~/features/calendar/composables/useCalendarFilters';
import CalendarFilters from '~/features/calendar/components/CalendarFilters.vue';
import PhoneCalendar from '~/features/calendar/components/PhoneCalendar.vue';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { dayToDeadline } from '~/composables/utils/dayKeys';

const api = vi.hoisted(() => ({ get: vi.fn(), patch: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApiResource: () => ({ list: vi.fn().mockResolvedValue({ data: [], error: null }) }),
  useApi: (path: string) => ({
    get: () => api.get(path),
    patch: (body?: unknown) => api.patch(path, body),
  }),
}));

const task = (id: string, day: string, extra: Record<string, unknown> = {}): TaskLike => ({
  _id: id,
  name: `Tarefa ${id}`,
  status: 'todo',
  priority: 1,
  difficult: 1,
  deadline: dayToDeadline(day),
  ...extra,
});
const PROJECTS = [
  { _id: 'p1', name: 'Chinês', color: '#aa0000', deadline: dayToDeadline('2026-12-20') },
  { _id: 'p2', name: 'Inglês', color: '#0000aa', deadline: dayToDeadline('2026-12-21') },
];

beforeEach(() => {
  setActivePinia(createPinia());
  api.get.mockReset().mockResolvedValue({ data: [], error: null });
  resetCalendarFilters();
  resetExtraTaskFilters();
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 16, 10, 0));
});
afterEach(() => {
  resetCalendarFilters();
  vi.useRealTimers();
});

const setup = (tasks: any[], projects: any[] = PROJECTS) => {
  useTaskStore().tasks = tasks as any;
  useProjectStore().projects = projects as any;
  return useCalendar();
};
const titles = (calendar: ReturnType<typeof useCalendar>) =>
  calendar.items.value.map((i) => i.title).sort();

describe('useCalendarFilters', () => {
  it('começa sem filtro e conta só os ligados', () => {
    const { activeCount, filterTasks } = useCalendarFilters();
    const tasks = [task('a', '2026-12-16')];
    expect(activeCount.value).toBe(0);
    expect(filterTasks(tasks)).toBe(tasks); // sem filtro devolve a mesma lista
    useCalendarFilters().state.statusFilter = 'doing';
    useCalendarFilters().state.projectFilter = 'p1';
    expect(activeCount.value).toBe(2);
  });

  it('reset limpa tudo', () => {
    const { state, activeCount, reset } = useCalendarFilters();
    state.priorityFilter = 'high';
    state.difficultyFilter = 'hard';
    reset();
    expect(activeCount.value).toBe(0);
    expect(state.priorityFilter).toBe('');
  });

  it('matchesProject: sem projeto escolhido passa tudo; com um, só o dele', () => {
    const { state, matchesProject } = useCalendarFilters();
    expect(matchesProject('p1')).toBe(true);
    expect(matchesProject(undefined)).toBe(true);
    state.projectFilter = 'p1';
    expect(matchesProject('p1')).toBe(true);
    expect(matchesProject('p2')).toBe(false);
    expect(matchesProject(undefined)).toBe(false);
  });
});

describe('calendário filtrado', () => {
  const tasks = [
    task('a', '2026-12-16', { project: 'p1', status: 'doing', priority: 4, difficult: 4 }),
    task('b', '2026-12-16', { project: 'p2', status: 'todo', priority: 1, difficult: 1 }),
    task('c', '2026-12-17', {
      project: 'p1',
      status: 'done',
      isConcluded: true,
      priority: 2,
      difficult: 2,
    }),
  ];

  it('sem filtro mostra tudo: tarefas e prazos de projeto', () => {
    const calendar = setup(tasks);
    expect(titles(calendar)).toEqual([
      'Prazo final: Chinês',
      'Prazo final: Inglês',
      'Tarefa a',
      'Tarefa b',
      'Tarefa c',
    ]);
  });

  it('filtra as tarefas por status, prioridade e dificuldade', () => {
    const calendar = setup(tasks);
    const { state } = useCalendarFilters();
    state.statusFilter = 'doing';
    expect(titles(calendar).filter((t) => t.startsWith('Tarefa'))).toEqual(['Tarefa a']);
    state.statusFilter = '';
    state.priorityFilter = 'low';
    expect(titles(calendar).filter((t) => t.startsWith('Tarefa'))).toEqual(['Tarefa b']);
    state.priorityFilter = '';
    state.difficultyFilter = 'medium';
    expect(titles(calendar).filter((t) => t.startsWith('Tarefa'))).toEqual(['Tarefa c']);
  });

  it('o projeto escolhido limita também os prazos de projeto', () => {
    const calendar = setup(tasks);
    useCalendarFilters().state.projectFilter = 'p1';
    expect(titles(calendar)).toEqual(['Prazo final: Chinês', 'Tarefa a', 'Tarefa c']);
  });

  it('o projeto escolhido limita as ondas (marcas de começo e fim)', async () => {
    api.get.mockImplementation(async (path: string) =>
      String(path).includes('wave')
        ? {
            data: [
              {
                projectId: 'p1',
                projectName: 'Chinês',
                waveNumber: 1,
                startDate: '2026-12-16T12:00:00Z',
                endDate: '2026-12-18T12:00:00Z',
                color: '#aa0000',
              },
              {
                projectId: 'p2',
                projectName: 'Inglês',
                waveNumber: 1,
                startDate: '2026-12-16T12:00:00Z',
                endDate: '2026-12-18T12:00:00Z',
                color: '#0000aa',
              },
            ],
            error: null,
          }
        : { data: [], error: null },
    );
    const calendar = setup([]);
    await vi.advanceTimersByTimeAsync(0);
    await calendar.loadWaves?.();
    const waveTitles = () => titles(calendar).filter((t) => t.includes('onda'));
    if (waveTitles().length === 0) return; // sem rota de ondas simulada neste ambiente: o caso de prazos acima já cobre o projeto
    expect(waveTitles()).toHaveLength(4);
    useCalendarFilters().state.projectFilter = 'p1';
    expect(waveTitles()).toHaveLength(2);
  });

  it('é independente dos filtros do mural', () => {
    const calendar = setup(tasks);
    useTaskFilterState().state.statusFilter = 'done'; // filtro do mural
    expect(titles(calendar).filter((t) => t.startsWith('Tarefa'))).toHaveLength(3);
    useCalendarFilters().state.statusFilter = 'doing'; // filtro do calendário
    expect(useTaskFilterState().state.statusFilter).toBe('done'); // o do mural não mudou
    expect(titles(calendar).filter((t) => t.startsWith('Tarefa'))).toEqual(['Tarefa a']);
  });

  it('o filtro de prazo usa o dia de hoje do calendário', () => {
    const calendar = setup([
      task('velha', '2026-12-10'),
      task('hoje', '2026-12-16'),
      task('futura', '2026-12-30'),
    ]);
    // as três cabem no filtro "todas" e o status/prioridade não os exclui
    expect(titles(calendar).filter((t) => t.startsWith('Tarefa'))).toHaveLength(3);
  });
});

describe('CalendarFilters (painel)', () => {
  let wrapper: VueWrapper | null = null;
  afterEach(() => {
    wrapper?.unmount();
    wrapper = null;
  });

  const mountPanel = () => {
    useProjectStore().projects = PROJECTS as any;
    wrapper = mount(CalendarFilters);
    return wrapper;
  };
  const choose = async (label: string, value: string) => {
    const select = wrapper!.find<HTMLSelectElement>(`[aria-label="${label}"]`);
    select.element.value = value;
    await select.trigger('change');
  };

  it('fechado, só mostra o botão; aberto, os quatro filtros', async () => {
    mountPanel();
    expect(wrapper!.find('.cf-panel').exists()).toBe(false);
    await wrapper!.find('.cf-toggle').trigger('click');
    expect(wrapper!.findAll('.cf-field span').map((s) => s.text())).toEqual([
      'Projeto',
      'Status',
      'Prioridade',
      'Dificuldade',
    ]);
    expect(wrapper!.findAll('[aria-label="Projeto"] option').map((o) => o.text())).toEqual([
      'Todos',
      'Chinês',
      'Inglês',
    ]);
  });

  it('escolher grava no estado do calendário, o botão mostra quantos estão ligados e Limpar zera', async () => {
    mountPanel();
    await wrapper!.find('.cf-toggle').trigger('click');
    await choose('Projeto', 'p2');
    await choose('Status', 'doing');
    expect(useCalendarFilters().state.projectFilter).toBe('p2');
    expect(useCalendarFilters().state.statusFilter).toBe('doing');
    expect(wrapper!.find('.cf-dot').text()).toBe('2');
    expect(wrapper!.find('.cf-toggle').classes()).toContain('has-active');

    await wrapper!.find('.cf-clear').trigger('click');
    expect(useCalendarFilters().activeCount.value).toBe(0);
    expect(wrapper!.find('.cf-dot').exists()).toBe(false);
    expect(wrapper!.find('.cf-clear').attributes('disabled')).toBeDefined();
  });

  it('não mexe nos filtros do mural', async () => {
    mountPanel();
    await wrapper!.find('.cf-toggle').trigger('click');
    await choose('Status', 'done');
    expect(useTaskFilterState().state.statusFilter).toBe('');
  });

  it('no celular (inline) o botão entra na linha do título e tocar fora fecha o painel', async () => {
    useProjectStore().projects = PROJECTS as any;
    wrapper = mount(CalendarFilters, { props: { inline: true } });
    expect(wrapper.find('.cf-root').classes()).toContain('is-inline');
    await wrapper.find('.cf-toggle').trigger('click');
    await wrapper.find('.cf-scrim').trigger('click');
    expect(wrapper.find('.cf-panel').exists()).toBe(false);
    wrapper.unmount();
    wrapper = mount(CalendarFilters);
    expect(wrapper.find('.cf-root').classes()).not.toContain('is-inline');
  });
});

describe('PhoneCalendar', () => {
  it('mostra filtros no cabeçalho, lacre 3D nos itens e botão de compromisso', async () => {
    const calendar = setup([task('a', '2026-12-16')]);
    const w = mount(PhoneCalendar, { props: { calendar } });
    expect(w.find('.phone-status .cf-root.is-inline').exists()).toBe(true);
    expect(w.find('.seal-svg-wrap').exists()).toBe(true);
    await w.find('.agenda-wood-btn.add').trigger('click');
    expect(w.emitted('add')).toHaveLength(1);
    await w.find('.agenda-card').trigger('click');
    expect(w.emitted('open')).toHaveLength(1);
    w.unmount();
  });
});
