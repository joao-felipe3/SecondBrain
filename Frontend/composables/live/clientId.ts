// Identidade desta aba nas gravações (cabeçalho X-Client-Id). O Backend devolve a aba no aviso ao vivo, e a aba que
// gravou não busca de novo o que ela mesma acabou de mudar (Fase 7, Onda C).

export const CLIENT_ID_HEADER = 'X-Client-Id';

function randomId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
      return crypto.randomUUID();
  } catch {
    // contexto sem crypto (http fora do localhost): cai no aleatório simples
  }
  return `aba-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

/** Um id por aba, sorteado quando a aba abre. */
export const CLIENT_ID = randomId();

/** Só gravação leva o cabeçalho: GET com cabeçalho próprio pediria uma checagem de CORS a mais. */
export function clientIdHeaders(method: string | undefined): Record<string, string> {
  return (method ?? 'GET').toUpperCase() === 'GET' ? {} : { [CLIENT_ID_HEADER]: CLIENT_ID };
}
