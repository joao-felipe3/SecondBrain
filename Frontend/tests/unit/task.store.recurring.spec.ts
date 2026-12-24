import { beforeEach, describe, expect, it, vi } from 'vitest';
import { commitAll } from '~/composables/ui/useUndo';
import { setActivePinia, createPinia } from 'pinia';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

const apiHandlers = vi.hoisted(() => {
  return {
    post: vi.fn(),
    patch: vi.fn(),
    remove: vi.fn(),
    get: vi.fn(),
  };
});

vi.mock('~/composables/api/useApi', () => {
  return {
    useApi: (path: string) => {
      return {
        post: (body?: any) => apiHandlers.post(path, body),
        patch: (body?: any) => apiHandlers.patch(path, body),
        remove: () => apiHandlers.remove(path),
        get: () => apiHandlers.get(path),
      };
    },
    useApiResource: (base: string) => ({ list: () => apiHandlers.get(base) }),
  };
});

describe('Task Store - recurring actions', () => {
  beforeEach(() => {
    setActivePinia(createPinia());

    apiHandlers.post.mockReset();
    apiHandlers.patch.mockReset();
    apiHandlers.remove.mockReset();
    apiHandlers.get.mockReset();
  });

  const occurrence = (id: string, extra: Partial<Task> = {}) =>
    ({
      _id: id,
      name: 'Alongar',
      status: 'todo',
      microTaskType: 'habit',
      parentRecurringId: 'series-1',
      ...extra,
    }) as Task;

  const dashboard = (over: Record<string, unknown> = {}) => ({
    habits: [
      { id: 'series-1', taskId: 'h2', name: 'Alongar', state: 'active', currentStreak: 3, ...over },
    ],
  });

  /** O servidor depois da mudança: a lista com a próxima ocorrência e o painel recalculado. */
  const serverNow = (tasks: Task[], summary = dashboard()) =>
    apiHandlers.get.mockImplementation(async (path: string) => ({
      data: path?.includes('habits') ? summary : tasks,
      error: null,
    }));

  const ids = () => useTaskStore().tasks.map((t) => t._id);

  beforeEach(() => serverNow([occurrence('h1', { status: 'done' }), occurrence('h2')]));

  it('pular: a próxima ocorrência e a sequência chegam do servidor', async () => {
    const store = useTaskStore();
    store.tasks = [occurrence('h1')];
    apiHandlers.post.mockResolvedValue({
      data: occurrence('h1', { status: 'done', recurringState: 'skipped' }),
      error: null,
    });

    expect((await store.skipRecurringTask('h1')).success).toBe(true);

    expect(apiHandlers.post).toHaveBeenCalledExactlyOnceWith('/tasks/h1/skip', {});
    expect(ids()).toEqual(['h1', 'h2']);
    expect(store.getHabitSummary('series-1')?.currentStreak).toBe(3);
  });

  it('concluir, de qualquer tela: busca a próxima em vez de pedir para gerar', async () => {
    const store = useTaskStore();
    apiHandlers.patch.mockResolvedValue({ data: occurrence('h1', { status: 'done' }), error: null });

    for (const conclude of [store.handleRecurringCompletion, store.concludeTask, store.setTaskStatus]) {
      store.tasks = [occurrence('h1')];
      await conclude('h1', 'done');
      await commitAll();
      await vi.waitFor(() => expect(ids()).toEqual(['h1', 'h2']));
    }
    expect(apiHandlers.post).not.toHaveBeenCalled();
  });

  it('uma tarefa comum concluída não recarrega a lista', async () => {
    const store = useTaskStore();
    store.tasks = [occurrence('t1', { parentRecurringId: undefined })];
    apiHandlers.patch.mockResolvedValue({
      data: occurrence('t1', { parentRecurringId: undefined, status: 'done' }),
      error: null,
    });
    const refresh = vi.spyOn(store, 'refreshHabits');
    await store.concludeTask('t1');
    await commitAll();
    expect(refresh).not.toHaveBeenCalled();
  });

  it('uma lista pedida antes da conclusão não apaga a próxima ocorrência', async () => {
    const store = useTaskStore();
    let answerOld!: (value: unknown) => void;
    const old = new Promise((resolve) => (answerOld = resolve));
    apiHandlers.get.mockImplementationOnce(() => old);
    const loading = store.loadTasks(true);

    const refreshing = store.refreshHabits();
    answerOld({ data: [occurrence('h1')], error: null });
    await Promise.all([loading, refreshing]);

    expect(ids()).toEqual(['h1', 'h2']);
  });

  it('pausar, retomar e encerrar chamam a série e atualizam o painel', async () => {
    const store = useTaskStore();
    apiHandlers.post.mockResolvedValue({ data: { ok: true }, error: null });
    serverNow([], dashboard({ state: 'paused' }));

    for (const action of ['pause', 'resume', 'end'] as const) {
      expect((await store.changeHabitSeries('h1', action)).success).toBe(true);
      expect(apiHandlers.post).toHaveBeenLastCalledWith(`/tasks/h1/series/${action}`, {});
    }
    expect(store.getHabitSummary('series-1')?.state).toBe('paused');
  });

  it('editar a série usa a rota da série; recusada, devolve o erro e não recarrega', async () => {
    const store = useTaskStore();
    apiHandlers.patch.mockResolvedValue({ data: occurrence('h1'), error: null });
    expect((await store.updateHabitSeries('h1', { name: 'Novo' })).success).toBe(true);
    expect(apiHandlers.patch).toHaveBeenCalledWith('/tasks/h1/series', { name: 'Novo' });

    apiHandlers.get.mockClear();
    apiHandlers.patch.mockResolvedValue({ data: null, error: new Error('Data final inválida') });
    expect((await store.updateHabitSeries('h1', {})).success).toBe(false);
    expect(apiHandlers.get).not.toHaveBeenCalled();
  });
});
