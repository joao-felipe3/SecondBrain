import { FRAME_REST_MS, restedFrame } from '~/composables/scene/restedFrame';

export type HallFrameCallback = (now: number) => void;

export function hallFrameInterval(compact: boolean, fpsDesktop = 30, fpsMobile = 24): number {
  return 1000 / (compact ? fpsMobile : fpsDesktop);
}

export function createHallFrameScheduler(options?: {
  compact?: () => boolean;
  hidden?: () => boolean;
  raf?: (callback: FrameRequestCallback) => number;
  cancelRaf?: (handle: number) => void;
  /** Descanso depois de um quadro desenhado, em ms. */
  restMs?: number;
}) {
  const compact =
    options?.compact ??
    (() => (typeof window !== 'undefined' ? window.matchMedia('(max-width: 960px)').matches : false));
  const hidden = options?.hidden ?? (() => (typeof document !== 'undefined' ? document.hidden : false));
  const raf =
    options?.raf ??
    ((callback: FrameRequestCallback) =>
      typeof requestAnimationFrame !== 'undefined' ? requestAnimationFrame(callback) : 0);
  const cancelRaf =
    options?.cancelRaf ??
    ((handle: number) => {
      if (handle && typeof cancelAnimationFrame !== 'undefined') cancelAnimationFrame(handle);
    });
  const callbacks = new Map<number, HallFrameCallback>();
  let nextId = 1;
  let frameHandle = 0;
  let cancelRest: (() => void) | null = null;
  const restMs = options?.restMs ?? 0;
  let lastFrame = -Infinity;

  const stop = () => {
    if (frameHandle) cancelRaf(frameHandle);
    frameHandle = 0;
    cancelRest?.();
    cancelRest = null;
  };

  const tick: FrameRequestCallback = (now) => {
    frameHandle = 0;
    cancelRest = null;
    if (hidden() || callbacks.size === 0) {
      lastFrame = -Infinity;
      return;
    }

    const interval = hallFrameInterval(compact());
    if (now - lastFrame >= interval - 2) {
      lastFrame = now;
      for (const callback of [...callbacks.values()]) callback(now);
      if (restMs > 0) {
        if (!frameHandle && !cancelRest && callbacks.size > 0) cancelRest = restedFrame(tick, restMs);
        return;
      }
    }

    if (frameHandle === 0 && callbacks.size > 0) {
      frameHandle = raf(tick);
    }
  };

  const subscribe = (callback: HallFrameCallback) => {
    const id = nextId++;
    callbacks.set(id, callback);
    if (!frameHandle && !cancelRest && !hidden()) frameHandle = raf(tick);
    return () => {
      callbacks.delete(id);
      if (callbacks.size === 0) stop();
    };
  };

  const handleVisibility = () => {
    stop();
    lastFrame = -Infinity;
    if (!hidden() && callbacks.size > 0) frameHandle = raf(tick);
  };

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibility);
  }

  return {
    subscribe,
    dispose: () => {
      stop();
      callbacks.clear();
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    },
  };
}

export const hallFrameScheduler = createHallFrameScheduler({ restMs: FRAME_REST_MS });
