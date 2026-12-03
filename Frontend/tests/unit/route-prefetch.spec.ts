import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { preloadRouteComponents } from '#imports';
import { prefetchSceneRoute, resetRoutePrefetchCache } from '~/composables/ui/useRoutePrefetch';

describe('useRoutePrefetch', () => {
  const OriginalImage = globalThis.Image;
  const createdImages: Array<{ src: string; decoding: string }> = [];

  beforeEach(() => {
    resetRoutePrefetchCache();
    createdImages.length = 0;
    vi.mocked(preloadRouteComponents).mockClear();

    globalThis.Image = class MockImage {
      src = '';
      decoding = '';
      decode = vi.fn().mockResolvedValue(undefined);
      constructor() {
        createdImages.push(this);
      }
    } as unknown as typeof Image;
  });

  afterEach(() => {
    globalThis.Image = OriginalImage;
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: undefined,
    });
  });

  it('pré-carrega rota e imagem de cena sem duplicar chamadas repetidas', () => {
    prefetchSceneRoute('/tasks');
    prefetchSceneRoute('/tasks');

    expect(preloadRouteComponents).toHaveBeenCalledTimes(1);
    expect(preloadRouteComponents).toHaveBeenCalledWith('/tasks');
    expect(createdImages).toHaveLength(1);
    expect(createdImages[0]).toMatchObject({
      src: '/imagens/Mural-expandido.webp',
      decoding: 'async',
    });

    prefetchSceneRoute('/projects');
    expect(preloadRouteComponents).toHaveBeenCalledWith('/projects');
    expect(createdImages[1]).toMatchObject({
      src: '/imagens/Projects-expandido.webp',
      decoding: 'async',
    });

    prefetchSceneRoute('/calendar');
    expect(preloadRouteComponents).toHaveBeenCalledWith('/calendar');
    expect(createdImages[2]).toMatchObject({
      src: '/imagens/Calendar-expandido.webp',
      decoding: 'async',
    });
  });

  it('respeita economia de dados (saveData) do navegador', () => {
    Object.defineProperty(navigator, 'connection', {
      configurable: true,
      value: { saveData: true },
    });

    prefetchSceneRoute('/tasks');

    expect(preloadRouteComponents).not.toHaveBeenCalled();
    expect(createdImages).toHaveLength(0);
  });
});
