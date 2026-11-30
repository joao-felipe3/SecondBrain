import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

const apiHandlers = vi.hoisted(() => ({
  remove: vi.fn(),
}));

vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    remove: () => apiHandlers.remove(path),
  }),
}));

describe('Task Store - deletion', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiHandlers.remove.mockReset();
  });

  it('uses the single-task deletion endpoint and removes the task from state', async () => {
    const store = useTaskStore();
    const id = '507f1f77bcf86cd799439011';
    store.tasks = [{ _id: id } as Task];
    apiHandlers.remove.mockResolvedValue({ data: { message: 'Task removed successfully' }, error: null });

    await expect(store.deleteTask(id)).resolves.toBe(true);

    expect(apiHandlers.remove).toHaveBeenCalledWith(`/tasks/item/${id}`);
    expect(store.tasks).toHaveLength(0);
  });

  it('keeps the task in state when the API rejects deletion', async () => {
    const store = useTaskStore();
    const id = '507f1f77bcf86cd799439011';
    const task = { _id: id } as Task;
    store.tasks = [task];
    apiHandlers.remove.mockResolvedValue({ data: null, error: new Error('Bad Request') });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(store.deleteTask(id)).resolves.toBe(false);

    expect(store.tasks).toEqual([task]);
  });

  it('does not request deletion without a valid task id', async () => {
    const store = useTaskStore();
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await expect(store.deleteTask(undefined)).resolves.toBe(false);
    await expect(store.deleteTask('undefined')).resolves.toBe(false);

    expect(apiHandlers.remove).not.toHaveBeenCalled();
  });

  it('removes a task whose backend identity is exposed as id', async () => {
    const store = useTaskStore();
    const id = '507f1f77bcf86cd799439011';
    store.tasks = [{ id, name: 'Task' } as Task];
    apiHandlers.remove.mockResolvedValue({ data: null, error: null });

    await expect(store.deleteTask(id)).resolves.toBe(true);

    expect(store.tasks).toHaveLength(0);
  });
});
