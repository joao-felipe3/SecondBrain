import { onBeforeUnmount, onMounted, type Ref } from 'vue';

/**
 * Marca com `is-offscreen` as chamas cuja luz está toda fora da janela: na cena do Saguão, o andar de cima só aparece no
 * celular e no ultrawide. Quem é observado é o halo, que é maior que a chama.
 */
export function useOffscreenRest(root: Ref<HTMLElement | null>, light: string) {
  let observer: IntersectionObserver | undefined;

  onMounted(() => {
    if (typeof IntersectionObserver === 'undefined' || !root.value) return;
    observer = new IntersectionObserver((entries) => {
      for (const { target, isIntersecting } of entries) {
        target.parentElement?.classList.toggle('is-offscreen', !isIntersecting);
      }
    });
    for (const el of root.value.querySelectorAll(light)) observer.observe(el);
  });
  onBeforeUnmount(() => observer?.disconnect());
}
