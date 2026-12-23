// A sessão vista pelo navegador (ADR-025). Quando o Backend responde 401, a tela de entrada cobre a página e os
// pedidos esperam aqui; depois da senha eles são refeitos. A página continua montada, então nada do que estava sendo
// escrito se perde.
import { readonly, ref } from 'vue';

const locked = ref(false);
let entrance: Promise<void> | null = null;
let open: (() => void) | null = null;

/** A tela de entrada deve aparecer? */
export const sessionLocked = readonly(locked);

/** Pede a senha (uma vez só, mesmo com vários pedidos recusados). A promessa resolve quando a pessoa entra. */
export function requireLogin(): Promise<void> {
  locked.value = true;
  entrance ??= new Promise<void>((resolve) => {
    open = resolve;
  });
  return entrance;
}

/** A pessoa entrou: solta os pedidos que esperavam. */
export function unlockSession(): void {
  locked.value = false;
  open?.();
  entrance = null;
  open = null;
}

/** Espera a pessoa entrar, ou desiste se o pedido for cancelado antes. */
export function waitForLogin(signal?: AbortSignal): Promise<void> {
  const entered = requireLogin();
  if (!signal) return entered;
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new DOMException('Pedido cancelado', 'AbortError'));
    if (signal.aborted) return cancel();
    signal.addEventListener('abort', cancel, { once: true });
    void entered.then(() => {
      signal.removeEventListener('abort', cancel);
      resolve();
    });
  });
}
