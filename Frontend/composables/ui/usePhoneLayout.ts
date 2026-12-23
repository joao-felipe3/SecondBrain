// A regra única do celular: tela com menos de 960 px de largura, ou em pé. Aqui a cena pintada não segura a
// interface: cada sala tem uma versão própria (`features/*/components/Phone*.vue`) dentro de `PhoneRoom`, com a barra
// de baixo (`PhoneBar`). As folhas de estilo usam a classe `is-phone` do <html>, para a regra não se repetir.
import { onMounted, readonly, ref } from 'vue';

export const PHONE_QUERY = '(max-width: 959px), (orientation: portrait)';

/** Nulo no servidor e até a página montar: quem desenha uma sala espera, para não montar a errada antes da certa. */
const isPhone = ref<boolean | null>(null);
let query: MediaQueryList | null = null;

function sync() {
  isPhone.value = query?.matches ?? false;
  document.documentElement.classList.toggle('is-phone', isPhone.value);
}

function start() {
  if (isPhone.value !== null) return;
  query = window.matchMedia?.(PHONE_QUERY) ?? null;
  query?.addEventListener('change', sync);
  sync();
}

/** Para os testes: volta ao estado de antes da montagem. */
export function resetPhoneLayout() {
  query?.removeEventListener('change', sync);
  query = null;
  isPhone.value = null;
  if (typeof document !== 'undefined') document.documentElement.classList.remove('is-phone');
}

/** Para textos fora dos componentes (um aviso que diz onde tocar). */
export const isPhoneLayout = () => isPhone.value === true;

export function usePhoneLayout() {
  onMounted(start);
  return { isPhone: readonly(isPhone) };
}
