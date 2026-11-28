import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { useProjectStore } from '~/stores/project';

const apiHandlers = vi.hoisted(() => ({
  list: vi.fn(),
  get: vi.fn(),
}));

vi.mock('~/composables/api/useApi', () => ({
  useApiResource: () => ({ list: apiHandlers.list }),
  useApi: (path: string) => ({
    get: () => apiHandlers.get(path),
  }),
}));

describe('Project Store', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    apiHandlers.list.mockReset();
    apiHandlers.get.mockReset();
  });

  it('shares an in-flight project load between callers', async () => {
    let resolveList!: (response: { data: { _id: string; name: string }[]; error: null }) => void;
    apiHandlers.list.mockReturnValue(
      new Promise((resolve) => {
        resolveList = resolve;
      }),
    );
    apiHandlers.get.mockResolvedValue({ data: [], error: null });

    const store = useProjectStore();
    const firstLoad = store.loadProjects();
    const secondLoad = store.loadProjects();

    expect(apiHandlers.list).toHaveBeenCalledTimes(1);

    resolveList({ data: [{ _id: 'p1', name: 'Project One' }], error: null });
    await Promise.all([firstLoad, secondLoad]);

    expect(store.projects).toHaveLength(1);
    expect(store.isLoading).toBe(false);
  });
});
