// A dica dos gráficos da Evolução: uma só na tela, ao passar o mouse, focar ou tocar numa marca.
import { ref, shallowRef } from 'vue';

const text = ref('');
const anchor = shallowRef<Element | null>(null);

function show(event: Event, value: string) {
  text.value = value;
  anchor.value = event.currentTarget as Element;
}
function hide() {
  anchor.value = null;
}

/** Os ouvintes de uma marca, para `v-on`. No toque, o clique vem depois do dedo sair e mantém a dica aberta. */
const tipOn = (value: string) => ({
  pointerenter: (event: Event) => show(event, value),
  focus: (event: Event) => show(event, value),
  click: (event: Event) => show(event, value),
  pointerleave: hide,
  blur: hide,
});

export const useChartTip = () => ({ text, anchor, hide, tipOn });
