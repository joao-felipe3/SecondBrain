// As páginas da lousa da Evolução. O CSS de EvolutionStage escreve o `main` em colunas, duas por página; aqui se conta
// quantas páginas deram e se vira de uma para outra.
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/** O vão entre duas colunas, igual ao `column-gap` de EvolutionStage. */
const GAP = 56;
/** Um giro da roda do mouse manda vários eventos: vira uma página só. */
const WHEEL_REST_MS = 450;

export function useSlatePages(slate: Ref<HTMLElement | null>) {
  const page = ref(0);
  const count = ref(1);
  const sheet = () => slate.value?.querySelector('main') ?? null;
  const goTo = (next: number) => {
    page.value = Math.min(Math.max(next, 0), count.value - 1);
  };
  const turn = (by: number) => goTo(page.value + by);

  function measure() {
    const main = sheet();
    if (!main) return;
    // o último ponto é a folga dos arredondamentos
    count.value = Math.max(1, Math.ceil((main.scrollWidth + GAP - 2) / (main.clientWidth + GAP)));
    goTo(page.value);
  }

  /** O foco do teclado chegou a outra página: ela se abre. */
  function follow(event: FocusEvent) {
    const main = sheet();
    if (!main?.clientWidth) return;
    // as duas medidas andam juntas com a página, mesmo no meio da virada
    const from = main.getBoundingClientRect().left;
    const { left } = (event.target as Element).getBoundingClientRect();
    goTo(Math.floor((left - from + GAP / 2) / (main.clientWidth + GAP)));
  }

  let lastWheel = 0;
  function roll(event: WheelEvent) {
    // com Ctrl é o zoom do navegador
    if (event.ctrlKey || !event.deltaY) return;
    const rested = event.timeStamp - lastWheel > WHEEL_REST_MS;
    if (rested) {
      lastWheel = event.timeStamp;
      turn(Math.sign(event.deltaY));
    }
  }

  let resize: ResizeObserver | undefined;
  let changes: MutationObserver | undefined;
  onMounted(() => {
    const main = sheet();
    if (!main || typeof ResizeObserver === 'undefined') return;
    // a altura é fixa: o que chega ou se abre lá dentro não muda o tamanho, só o número de páginas
    resize = new ResizeObserver(measure);
    resize.observe(main);
    changes = new MutationObserver(measure);
    changes.observe(main, {
      childList: true,
      characterData: true,
      subtree: true,
      attributeFilter: ['open'],
    });
    void document.fonts?.ready.then(measure);
  });
  onBeforeUnmount(() => {
    resize?.disconnect();
    changes?.disconnect();
  });

  return { page, count, turn, follow, roll };
}
