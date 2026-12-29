import { computed, ref } from 'vue';
import { preloadRouteComponents } from '#imports';
import {
  preloadHallAssetPlan,
  preloadImage,
  preloadWithConcurrency,
} from '~/features/hall/composables/useHallLife';
import { isPhoneLayout } from '~/composables/ui/usePhoneLayout';
import { useTaskStore } from '~/stores/task';
import { useProjectStore } from '~/stores/project';
import { usePlayerStore } from '~/stores/player';

const BOOTSTRAP_ROUTES = ['/', '/tasks', '/projects', '/calendar'] as const;
const SCENE_IMAGES = [
  '/imagens/Entrada-expandida.webp',
  '/imagens/Mural-expandido.webp',
  '/imagens/Projects-expandido.webp',
  '/imagens/Calendar-expandido.webp',
] as const;
/** No celular as salas usam só os recortes (`scripts/phone-art.py`): nada da cena inteira é baixado. */
const PHONE_IMAGES = ['hall', 'mural', 'plank', 'library', 'agenda-room'].map(
  (name) => `/imagens/phone/${name}.webp`,
);
const API_TIMEOUT_MS = 12_000;

const isBootstrapping = ref(false);
const isReady = ref(false);
const overlayDismissed = ref(false);
const completedSteps = ref(0);
const totalSteps = ref(1);
const currentLabel = ref('Preparando as rotas da Guilda...');

let activePromise: Promise<void> | null = null;

type GuildSplashBridge = {
  setProgress?: (pct: number, label?: string) => void;
  setReady?: () => void;
  close?: () => void;
};

function getSplashBridge(): GuildSplashBridge | null {
  if (typeof window === 'undefined') return null;
  return (window as unknown as { __GUILD_SPLASH__?: GuildSplashBridge }).__GUILD_SPLASH__ ?? null;
}

function yieldToFrame(): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  return new Promise((resolve) => {
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
    };
    if (typeof win.requestIdleCallback === 'function') {
      win.requestIdleCallback(() => setTimeout(resolve, 16), { timeout: 250 });
    } else if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => setTimeout(resolve, 24));
    } else {
      setTimeout(resolve, 24);
    }
  });
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise
      .then((value) => {
        clearTimeout(timer);
        resolve(value);
      })
      .catch(() => {
        clearTimeout(timer);
        resolve(null);
      });
  });
}

export function resetAppBootstrap(): void {
  activePromise = null;
  isBootstrapping.value = false;
  isReady.value = false;
  overlayDismissed.value = false;
  completedSteps.value = 0;
  totalSteps.value = 1;
  currentLabel.value = 'Preparando as rotas da Guilda...';
}

export function useAppBootstrap() {
  const progress = computed(() => {
    if (isReady.value) return 100;
    if (totalSteps.value <= 0) return 0;
    return Math.min(100, Math.round((completedSteps.value / totalSteps.value) * 100));
  });

  function dismissOverlay(): void {
    overlayDismissed.value = true;
  }

  function runBootstrap(): Promise<void> {
    if (typeof window === 'undefined') {
      isReady.value = true;
      return Promise.resolve();
    }
    if (isReady.value) return Promise.resolve();
    if (activePromise) return activePromise;

    const taskStore = useTaskStore();
    const projectStore = useProjectStore();
    const essentialImages = Array.from(
      new Set<string>(
        isPhoneLayout() ? PHONE_IMAGES : [...SCENE_IMAGES, ...preloadHallAssetPlan().essential],
      ),
    );

    const apiStepCount = 4;
    totalSteps.value = BOOTSTRAP_ROUTES.length + essentialImages.length + apiStepCount;
    completedSteps.value = 0;
    isBootstrapping.value = true;
    currentLabel.value = 'Preparando as rotas da Guilda...';

    const bump = (label?: string) => {
      completedSteps.value = Math.min(totalSteps.value, completedSteps.value + 1);
      if (label) currentLabel.value = label;
      getSplashBridge()?.setProgress?.(
        Math.min(100, Math.round((completedSteps.value / totalSteps.value) * 100)),
        currentLabel.value,
      );
    };

    activePromise = (async () => {
      try {
        // 1. Dispara chamadas de rede primeiro (I/O em paralelo não trava o loop de 60 FPS)
        const dataTask = Promise.allSettled([
          withTimeout(Promise.resolve(taskStore.loadTasks()), API_TIMEOUT_MS).finally(() =>
            bump('Consultando o Livro de Registros...'),
          ),
          withTimeout(Promise.resolve(taskStore.loadHabitsDashboard()), API_TIMEOUT_MS).finally(() =>
            bump('Verificando missões e hábitos...'),
          ),
          withTimeout(Promise.resolve(usePlayerStore().load()), API_TIMEOUT_MS).finally(() =>
            bump('Chamando o herói da guilda...'),
          ),
          withTimeout(Promise.resolve(projectStore.loadProjects()), API_TIMEOUT_MS).finally(() => {
            bump('Organizando os grimórios...');
            const first = (projectStore as { projects?: Array<{ _id?: string; id?: string }> })
              .projects?.[0];
            const pid = first?._id ?? first?.id;
            if (pid) {
              void import('~/composables/api')
                .then(({ useApi }) => {
                  const base = `/projects/${pid}`;
                  return Promise.allSettled([
                    useApi(`${base}/pace`).get(),
                    useApi(`${base}/risks/board`).get(),
                    useApi(`${base}/rtm-matrix`).get(),
                  ]);
                })
                .catch(() => {});
            }
          }),
        ]);

        // 2. Pré-carrega chunks de rotas um por vez, cedendo um frame entre cada um para manter o jogo fluido
        const routesTask = (async () => {
          for (const route of BOOTSTRAP_ROUTES) {
            await yieldToFrame();
            try {
              await withTimeout(Promise.resolve(preloadRouteComponents(route)), API_TIMEOUT_MS);
            } finally {
              bump('Iluminando o Saguão e a Biblioteca...');
            }
          }
        })();

        // 3. Decodifica imagens grandes uma por vez (concorrência 1) cedendo frames entre elas
        const imagesTask = preloadWithConcurrency(
          essentialImages,
          async (url) => {
            await yieldToFrame();
            await withTimeout(preloadImage(url), API_TIMEOUT_MS);
            bump('Desenrolando o Mural de Contratos...');
          },
          1,
        );

        await Promise.allSettled([dataTask, routesTask, imagesTask]);
        completedSteps.value = totalSteps.value;
        currentLabel.value = 'Tudo pronto!';
        isReady.value = true;
        getSplashBridge()?.setReady?.();
      } finally {
        isBootstrapping.value = false;
      }
    })();

    return activePromise;
  }

  return {
    isBootstrapping,
    isReady,
    overlayDismissed,
    completedSteps,
    totalSteps,
    progress,
    currentLabel,
    runBootstrap,
    dismissOverlay,
  };
}
