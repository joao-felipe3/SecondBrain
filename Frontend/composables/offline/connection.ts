// O app sabe se fala com o servidor (Fase 17, item 15). O `navigator.onLine` não basta: com o Wi-Fi ligado e sem
// internet ele diz que está tudo bem. Quem decide é uma pergunta ao próprio servidor, feita só depois de uma falha.
import { readonly, ref } from 'vue';

/** Pergunta ao servidor se ele está de pé. */
type Probe = () => Promise<boolean>;

const down = ref(false);
const listeners = new Set<() => void>();
let probe: Probe | null = null;
let asking: Promise<void> | null = null;

/** Sem conexão com o servidor? */
export const offline = readonly(down);

/** O servidor está com o banco de teste aberto, e não com o de uso? */
export const testDatabase = ref(false);

/** Liga a verificação. Antes disso (servidor, testes) as falhas não mudam nada. */
export function watchConnection(ask: Probe | null): void {
  probe = ask;
  asking = null;
  if (!ask) down.value = false;
}

/** Chamado quando a conexão volta. Devolve a função que desfaz. */
export function onReconnect(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** O servidor respondeu a algum pedido. */
export function serverAnswered(): void {
  if (!down.value) return;
  down.value = false;
  for (const listener of listeners) listener();
}

/** Um pedido ficou sem resposta (ou a rede avisou que mudou): confere, porque pode ter sido só aquele. */
export function checkConnection(): Promise<void> {
  if (!probe) return Promise.resolve();
  asking ??= probe()
    .catch(() => false)
    .then((up) => {
      if (up) serverAnswered();
      else if (probe) down.value = true;
    })
    .finally(() => {
      asking = null;
    });
  return asking;
}
