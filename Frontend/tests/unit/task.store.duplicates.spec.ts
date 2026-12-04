import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

const api = vi.hoisted(() => ({ post: vi.fn(), patch: vi.fn(), list: vi.fn() }));

vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    post: (body: unknown) => api.post(path, body),
    patch: (body: unknown) => api.patch(path, body),
  }),
}));
vi.mock('~/composables/api/useTasksApi', () => ({
  useTasksApi: () => ({ list: () => api.list() }),
}));

const task = (id: string, name = 'Lavar a louça', extra: Record<string, unknown> = {}) =>
  ({ _id: id, name, ...extra }) as unknown as Task;

beforeEach(() => {
  setActivePinia(createPinia());
  api.post.mockReset();
  api.patch.mockReset();
  api.list.mockReset();
});

describe('Task Store - sem tarefas repetidas', () => {
  it('criar uma tarefa que a lista carregada já trouxe não a repete', async () => {
    const store = useTaskStore();
    store.tasks = [task('a')];
    api.post.mockResolvedValue({ data: task('a'), error: null });

    await store.createTask({ name: 'Lavar a louça' });

    expect(store.tasks).toHaveLength(1);
  });

  it('a lista que chega depois de uma criação não perde a tarefa criada nem a repete', async () => {
    const store = useTaskStore();
    store.tasks = [task('x')];

    let finishLoad!: (value: unknown) => void;
    api.list.mockReturnValue(new Promise((resolve) => (finishLoad = resolve)));
    const loading = store.loadTasks(true);

    // a tarefa nova é criada com a lista ainda a caminho
    api.post.mockResolvedValue({ data: task('novo'), error: null });
    await store.createTask({ name: 'nova' });

    // a resposta da lista é anterior à criação: não traz a nova
    finishLoad({ data: [task('x')], error: null });
    await loading;
    expect(store.tasks.map((t) => t._id)).toEqual(['x', 'novo']);

    // e se a lista já a trouxer, não entra duas vezes
    api.list.mockResolvedValue({ data: [task('x'), task('novo')], error: null });
    await store.loadTasks(true);
    expect(store.tasks.map((t) => t._id)).toEqual(['x', 'novo']);
  });

  it('a lista do servidor com o mesmo id repetido fica com uma cópia', async () => {
    const store = useTaskStore();
    api.list.mockResolvedValue({ data: [task('a'), task('a'), task('b')], error: null });
    await store.loadTasks(true);
    expect(store.tasks.map((t) => t._id)).toEqual(['a', 'b']);
  });

  it('editar atualiza todas as cópias do id, sem deixar uma velha', async () => {
    const store = useTaskStore();
    store.tasks = [task('a', 'velha'), task('b'), task('a', 'velha')];
    api.patch.mockResolvedValue({ data: task('a', 'nova'), error: null });

    await store.updateTask('a', { name: 'nova' });

    expect(store.tasks.filter((t) => t._id === 'a').map((t) => t.name)).toEqual(['nova', 'nova']);
  });

  it('upsertTask troca pelo id e acrescenta o que é novo', () => {
    const store = useTaskStore();
    store.tasks = [task('a', 'velha')];
    store.upsertTask(task('a', 'nova'));
    store.upsertTask(task('c'));
    expect(store.tasks.map((t) => `${t._id}:${t.name}`)).toEqual(['a:nova', 'c:Lavar a louça']);
  });

  it('a API devolve só `id`: a lista fica com `_id` e `id`, e editar troca a tarefa certa', async () => {
    const store = useTaskStore();
    api.list.mockResolvedValue({
      data: [
        { id: 'a', name: 'velha' },
        { id: 'b', name: 'outra' },
      ],
      error: null,
    });
    await store.loadTasks(true);
    expect(store.tasks.map((t) => [t._id, t.id])).toEqual([
      ['a', 'a'],
      ['b', 'b'],
    ]);

    api.patch.mockResolvedValue({ data: { id: 'a', name: 'nova' }, error: null });
    await store.updateTask('a', { name: 'nova' });
    expect(store.tasks.map((t) => t.name)).toEqual(['nova', 'outra']);
    expect(store.tasks[0]!._id).toBe('a');
  });

  it('criar com resposta só com `id` também deixa `_id`', async () => {
    const store = useTaskStore();
    api.post.mockResolvedValue({ data: { id: 'n', name: 'nova' }, error: null });
    await store.createTask({ name: 'nova' });
    expect(store.tasks[0]).toMatchObject({ _id: 'n', id: 'n' });
  });

  it('marcar um passo do checklist não faz a tarefa perder o `_id` (a API responde só com `id`)', async () => {
    const store = useTaskStore();
    store.tasks = [task('a')];
    api.patch.mockResolvedValue({
      data: { id: 'a', name: 'Lavar a louça', checklist: [] },
      error: null,
    });
    await store.updateMicroTaskChecklistItem('a', 0, true);
    expect(store.tasks[0]).toMatchObject({ _id: 'a', id: 'a' });
  });
});
