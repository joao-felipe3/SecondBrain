import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useProjectStore } from '~/stores/project';
import { useProjects } from '~/features/projects/composables/useProjects';
import { useCalendar } from '~/features/calendar/composables/useCalendar';
import { pickDefaultProject } from '~/features/tasks/composables/useTaskHelpers';
import { resetCalendarFilters } from '~/features/calendar/composables/useCalendarFilters';
import { dayToDeadline } from '~/composables/utils/dayKeys';

const api = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApiResource: () => ({ list: vi.fn().mockResolvedValue({ data: [], error: null }) }),
  useApi: (path: string) => ({
    get: () => api.get(path),
    post: (body?: unknown) => api.post(path, body),
  }),
}));

const GOAL = { _id: 'g1', name: 'Chinês', color: '#aa0000', deadline: dayToDeadline('2026-12-20') };
const ROUTINE = {
  _id: 'r1',
  name: 'Cotidiano',
  color: '#8a6d3b',
  kind: 'routine' as const,
  deadline: '2126-01-01T00:00:00.000Z',
};

beforeEach(() => {
  setActivePinia(createPinia());
  api.get.mockReset().mockResolvedValue({ data: [], error: null });
  api.post.mockReset();
  resetCalendarFilters();
});

describe('projeto Cotidiano', () => {
  it('goalProjects esconde o Cotidiano; routineProject o acha', () => {
    const store = useProjectStore();
    store.projects = [GOAL, ROUTINE] as any;
    expect(store.goalProjects.map((p) => p._id)).toEqual(['g1']);
    expect(store.routineProject?._id).toBe('r1');
    expect(store.projects).toHaveLength(2); // as tarefas ainda enxergam o projeto (nome, cor)
  });

  it('ensureRoutineProject pede ao servidor uma vez e coloca na lista', async () => {
    api.post.mockResolvedValue({ data: ROUTINE, error: null });
    const store = useProjectStore();
    store.projects = [GOAL] as any;

    const first = await store.ensureRoutineProject();
    const second = await store.ensureRoutineProject();

    expect(first?._id).toBe('r1');
    expect(second?._id).toBe('r1');
    expect(api.post).toHaveBeenCalledTimes(1);
    expect(api.post.mock.calls[0]?.[0]).toBe('/projects/routine');
    expect(store.projects.map((p) => p._id)).toEqual(['g1', 'r1']);
  });

  it('se o servidor falhar, devolve undefined e não suja a lista', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    api.post.mockResolvedValue({ data: null, error: new Error('x') });
    const store = useProjectStore();
    expect(await store.ensureRoutineProject()).toBeUndefined();
    expect(store.projects).toEqual([]);
    spy.mockRestore();
  });

  it('a Biblioteca (useProjects) lista só os projetos com meta', () => {
    const store = useProjectStore();
    store.projects = [GOAL, ROUTINE] as any;
    expect(useProjects().projects.value.map((p) => p._id)).toEqual(['g1']);
  });

  it('o calendário não cria marca de prazo para o Cotidiano, mas mostra as tarefas dele', () => {
    const store = useProjectStore();
    store.projects = [GOAL, ROUTINE] as any;
    const task = {
      _id: 't1',
      name: 'Lavar a louça',
      status: 'todo',
      priority: 1,
      difficult: 1,
      project: 'r1',
      deadline: dayToDeadline('2026-12-16'),
    };
    // o store de tarefas é lido pelo calendário
    return import('~/stores/task').then(({ useTaskStore }) => {
      useTaskStore().tasks = [task] as any;
      const titles = useCalendar().items.value.map((i) => i.title);
      expect(titles).toContain('Lavar a louça');
      expect(titles).toContain('Prazo final: Chinês');
      expect(titles.some((t) => t.includes('Cotidiano'))).toBe(false);
    });
  });

  it('tarefa nova: projeto filtrado primeiro, senão o Cotidiano, senão nenhum', () => {
    expect(pickDefaultProject('g1', 'r1')).toBe('g1');
    expect(pickDefaultProject('', 'r1')).toBe('r1');
    expect(pickDefaultProject(undefined, undefined)).toBeNull();
  });
});
