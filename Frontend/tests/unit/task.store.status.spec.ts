import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useTaskStore } from '~/stores/task';
import type { Task } from '~/models/Task';

const apiHandlers = vi.hoisted(() => ({
  patch: vi.fn(),
}));

vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({
    patch: (payload?: unknown) => apiHandlers.patch(path, payload),
  }),
}));

describe('Task Store - status updates', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiHandlers.patch.mockReset();
  });

  it('updates a task returned by the backend with an id field', async () => {
    const store = useTaskStore();
    const id = '507f1f77bcf86cd799439011';
    store.tasks = [{ id, status: 'todo' } as Task];
    apiHandlers.patch.mockResolvedValue({
      data: { _id: id, status: 'doing' },
      error: null,
    });

    await expect(store.setTaskStatus(id, 'doing')).resolves.toMatchObject({ success: true });

    expect(apiHandlers.patch).toHaveBeenCalledWith(`/tasks/${id}/status`, { status: 'doing' });
    expect(store.tasks[0]).toMatchObject({ _id: id, status: 'doing' });
  });
});
