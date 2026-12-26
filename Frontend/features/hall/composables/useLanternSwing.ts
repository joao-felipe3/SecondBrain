import { onUnmounted, shallowRef, watch, type Ref } from 'vue';
import {
  isResting,
  LANTERNS,
  litAt,
  PUSH,
  swingStep,
  type Swing,
} from '~/features/hall/composables/stairLanterns';

/**
 * Ângulo de cada lampião da escada, em graus. Quem acende leva um empurrão; com a escada aberta fica uma brisa leve, e
 * depois de fechada eles param sozinhos. Só roda enquanto algum se mexe.
 */
export function useLanternSwing(open: Ref<boolean>, progress: Ref<number>) {
  const angles = shallowRef<number[]>(LANTERNS.map(() => 0));
  let swings: Swing[] = LANTERNS.map(() => ({ angle: 0, speed: 0 }));
  let raf: number | null = null;
  let last: number | null = null;

  function tick(now: number) {
    // uma aba que volta do fundo não pode dar um salto no balanço
    const seconds = Math.min((now - (last ?? now)) / 1000, 1 / 30);
    last = now;
    swings = swings.map((swing, i) => {
      const lit = open.value && litAt(i, progress.value) > 0;
      return swingStep(swing, seconds, lit ? 30 * Math.sin(now / 900 + i * 1.7) : 0);
    });
    const resting = !open.value && swings.every(isResting);
    angles.value = swings.map(({ angle }, i) => (resting ? 0 : angle * LANTERNS[i]!.sway));
    raf = resting ? null : requestAnimationFrame(tick);
  }

  watch(open, (value) => {
    if (!value || raf !== null) return;
    last = null;
    raf = requestAnimationFrame(tick);
  });
  watch(progress, (value, before) => {
    swings = swings.map((swing, i) =>
      litAt(i, value) > 0 && litAt(i, before) === 0
        ? { ...swing, speed: swing.speed + (i % 2 ? PUSH : -PUSH) }
        : swing,
    );
  });
  onUnmounted(() => {
    if (raf !== null) cancelAnimationFrame(raf);
  });

  return angles;
}
