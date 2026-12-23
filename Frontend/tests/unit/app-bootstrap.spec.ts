import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPinia, setActivePinia } from 'pinia';
import { preloadRouteComponents } from '#imports';

const mocks = vi.hoisted(() => ({
  preloadImage: vi.fn().mockResolvedValue(undefined),
  loadTasks: vi.fn().mockResolvedValue(undefined),
  loadHabitsDashboard: vi.fn().mockResolvedValue(null),
  loadProjects: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('~/features/hall/composables/useHallLife', () => ({
  preloadHallAssetPlan: () => ({ essential: ['/vfx/hall-life/test/a.webp'], background: [] }),
  preloadImage: mocks.preloadImage,
  preloadWithConcurrency: async (urls: string[], loader: (u: string) => Promise<void>) => {
    for (const u of urls) await loader(u);
  },
}));

const phone = vi.hoisted(() => ({ value: false }));
vi.mock('~/composables/ui/usePhoneLayout', () => ({ isPhoneLayout: () => phone.value }));

vi.mock('~/stores/task', () => ({
  useTaskStore: () => ({
    loadTasks: mocks.loadTasks,
    loadHabitsDashboard: mocks.loadHabitsDashboard,
  }),
}));

vi.mock('~/stores/project', () => ({
  useProjectStore: () => ({
    loadProjects: mocks.loadProjects,
  }),
}));

import { resetAppBootstrap, useAppBootstrap } from '~/composables/ui/useAppBootstrap';

describe('useAppBootstrap', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    resetAppBootstrap();
    vi.mocked(preloadRouteComponents).mockClear();
    mocks.preloadImage.mockClear();
    mocks.loadTasks.mockReset().mockResolvedValue(undefined);
    mocks.loadHabitsDashboard.mockReset().mockResolvedValue(null);
    mocks.loadProjects.mockReset().mockResolvedValue(undefined);
  });

  it('pré-carrega todas as rotas, imagens de cena e stores até 100%', async () => {
    const { runBootstrap, isReady, progress } = useAppBootstrap();
    expect(isReady.value).toBe(false);

    await runBootstrap();

    expect(isReady.value).toBe(true);
    expect(progress.value).toBe(100);
    expect(preloadRouteComponents).toHaveBeenCalledWith('/');
    expect(preloadRouteComponents).toHaveBeenCalledWith('/tasks');
    expect(preloadRouteComponents).toHaveBeenCalledWith('/projects');
    expect(preloadRouteComponents).toHaveBeenCalledWith('/calendar');
    expect(mocks.preloadImage).toHaveBeenCalledWith('/imagens/Entrada-expandida.webp');
    expect(mocks.preloadImage).toHaveBeenCalledWith('/imagens/Mural-expandido.webp');
    expect(mocks.preloadImage).toHaveBeenCalledWith('/imagens/Projects-expandido.webp');
    expect(mocks.preloadImage).toHaveBeenCalledWith('/imagens/Calendar-expandido.webp');
    expect(mocks.loadTasks).toHaveBeenCalledTimes(1);
    expect(mocks.loadHabitsDashboard).toHaveBeenCalledTimes(1);
    expect(mocks.loadProjects).toHaveBeenCalledTimes(1);
  });

  it('no celular baixa só os recortes das salas, nunca a cena inteira', async () => {
    phone.value = true;
    await useAppBootstrap().runBootstrap();
    phone.value = false;
    const urls = mocks.preloadImage.mock.calls.map(([url]) => String(url));
    expect(urls.length).toBeGreaterThan(0);
    expect(urls.every((url) => url.startsWith('/imagens/phone/'))).toBe(true);
  });

  it('é idempotente e não refaz fetches em chamadas subsequentes', async () => {
    const { runBootstrap } = useAppBootstrap();
    await runBootstrap();
    await runBootstrap();

    expect(mocks.loadTasks).toHaveBeenCalledTimes(1);
    expect(mocks.loadProjects).toHaveBeenCalledTimes(1);
  });

  it('tolera falhas de API e ainda finaliza em 100%', async () => {
    mocks.loadTasks.mockRejectedValueOnce(new Error('offline'));
    mocks.loadProjects.mockRejectedValueOnce(new Error('timeout'));

    const setProgress = vi.fn();
    const setReady = vi.fn();
    (window as unknown as { __GUILD_SPLASH__?: unknown }).__GUILD_SPLASH__ = {
      setProgress,
      setReady,
    };

    const { runBootstrap, isReady, progress } = useAppBootstrap();
    await runBootstrap();

    expect(isReady.value).toBe(true);
    expect(progress.value).toBe(100);
    expect(setProgress).toHaveBeenCalled();
    expect(setReady).toHaveBeenCalledTimes(1);
    delete (window as unknown as { __GUILD_SPLASH__?: unknown }).__GUILD_SPLASH__;
  });
});
