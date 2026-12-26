import { onUnmounted, ref, watch, type Ref } from 'vue';

/** Sai rápido e assenta devagar, como uma porta empurrada. */
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
/** Começa e termina devagar, para um movimento que se acompanha com os olhos. */
export const easeInOut = (t: number) => t * t * (3 - 2 * t);

/**
 * Abertura de uma porta do Saguão, de 0 (fechada) a 1 (aberta), com curva "ease-out cúbica" (ou a de `ease`). Roda por
 * requestAnimationFrame e não por transição CSS: com os efeitos de animação do Windows desligados, o
 * prefers-reduced-motion faria a porta pular direto para aberta.
 */
export function useDoorSwing(
  open: Ref<boolean>,
  openMs: number,
  closeMs: number,
  ease: (t: number) => number = easeOutCubic,
) {
  const progress = ref(0);
  let raf: number | null = null;

  function stop() {
    if (raf !== null) cancelAnimationFrame(raf);
    raf = null;
  }

  function animateTo(target: number, duration: number) {
    stop();
    const from = progress.value;
    let start: number | null = null;
    const tick = (now: number) => {
      start ??= now;
      const t = Math.min((now - start) / duration, 1);
      progress.value = from + (target - from) * ease(t);
      raf = t < 1 ? requestAnimationFrame(tick) : null;
    };
    raf = requestAnimationFrame(tick);
  }

  watch(open, (value) => animateTo(value ? 1 : 0, value ? openMs : closeMs));
  if (open.value) animateTo(1, openMs);
  onUnmounted(stop);

  return progress;
}
