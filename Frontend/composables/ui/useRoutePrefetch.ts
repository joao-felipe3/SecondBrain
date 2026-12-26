import { preloadRouteComponents } from '#imports';

/**
 * Prefetch leve de rotas e imagens de fundo das cenas diegéticas.
 * Chamado no hover dos portais do Saguão para que o chunk da rota e a imagem
 * WebP já estejam em cache/decodificados antes do clique.
 */

const SCENE_BG_BY_ROUTE: Record<string, string> = {
  '/tasks': '/imagens/Mural-expandido.webp',
  '/projects': '/imagens/Projects-expandido.webp',
  '/calendar': '/imagens/Calendar-expandido.webp',
  '/shop': '/imagens/Shop-expandido.webp',
  '/day': '/imagens/Day-expandido.webp',
  '/chronicles': '/imagens/Chronicles-expandido.webp',
  '/evolution': '/imagens/Evolution-expandido.webp',
};

const prefetchedRoutes = new Set<string>();
const prefetchedImages = new Set<string>();

function isSaveDataEnabled(): boolean {
  if (typeof navigator === 'undefined') return false;
  const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return Boolean(conn?.saveData);
}

export function resetRoutePrefetchCache(): void {
  prefetchedRoutes.clear();
  prefetchedImages.clear();
}

export function prefetchSceneRoute(path: string): void {
  if (typeof window === 'undefined' || isSaveDataEnabled()) return;

  if (!prefetchedRoutes.has(path)) {
    prefetchedRoutes.add(path);
    try {
      void Promise.resolve(preloadRouteComponents(path)).catch(() => {});
    } catch {
      // Silencioso: prefetch é oportunista e nunca deve bloquear navegação.
    }
  }

  const bgUrl = SCENE_BG_BY_ROUTE[path];
  if (bgUrl && !prefetchedImages.has(bgUrl) && typeof Image !== 'undefined') {
    prefetchedImages.add(bgUrl);
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = bgUrl;
      void img.decode?.().catch(() => {});
    } catch {
      // Ignora falhas de pré-decodificação (ex.: ambientes sem suporte a Image.decode).
    }
  }
}
