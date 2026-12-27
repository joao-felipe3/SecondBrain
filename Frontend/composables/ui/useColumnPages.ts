// Páginas no lugar da rolagem, para o texto escrito numa cena pintada (a lousa da Evolução, as folhas das Crônicas).
// O CSS da sala escreve o conteúdo em colunas de altura fixa; aqui se conta quantas páginas deram e se vira de uma para
// outra. O conteúdo é o único filho de `frame`, e a sala o desloca com `--page`.
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

/** O vão entre duas colunas quando o CSS não diz (nos testes não há folha de estilo). */
const GAP = 56;
/** Um giro da roda do mouse manda vários eventos: vira uma página só. */
const WHEEL_REST_MS = 450;

export function useColumnPages(frame: Ref<HTMLElement | null>) {
  const page = ref(0);
  const count = ref(1);
  const sheet = () => (frame.value?.firstElementChild ?? null) as HTMLElement | null;
  const gapOf = (el: HTMLElement) => parseFloat(getComputedStyle(el).columnGap) || GAP;
  const goTo = (next: number) => {
    page.value = Math.min(Math.max(next, 0), count.value - 1);
  };
  const turn = (by: number) => goTo(page.value + by);

  function measure() {
    const main = sheet();
    if (!main) return;
    // o último ponto é a folga dos arredondamentos
    const gap = gapOf(main);
    count.value = Math.max(1, Math.ceil((main.scrollWidth + gap - 2) / (main.clientWidth + gap)));
    goTo(page.value);
  }

  /** Vai para a página onde o elemento está. */
  function show(element: Element) {
    const main = sheet();
    if (!main?.clientWidth) return;
    // o que acabou de chegar pode ter criado a página
    measure();
    // as duas medidas andam juntas com a página, mesmo no meio da virada
    const from = main.getBoundingClientRect().left;
    const { left } = element.getBoundingClientRect();
    const gap = gapOf(main);
    goTo(Math.floor((left - from + gap / 2) / (main.clientWidth + gap)));
  }

  /** O foco do teclado chegou a outra página: ela se abre. */
  const follow = (event: FocusEvent) => show(event.target as Element);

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

  return { page, count, turn, measure, show, follow, roll };
}
