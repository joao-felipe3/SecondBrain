// Fonte única do `userId`. Não há login: o id vem do `localStorage` (chave `userId`) e, sem ele, vale `default-user`.

export const USER_ID_KEY = 'userId';
export const DEFAULT_USER_ID = 'default-user';

/** Seguro fora do navegador (SSR) e com o `localStorage` bloqueado. */
export function getUserId(): string {
  if (typeof window === 'undefined') return DEFAULT_USER_ID;
  try {
    return window.localStorage.getItem(USER_ID_KEY) || DEFAULT_USER_ID;
  } catch {
    return DEFAULT_USER_ID;
  }
}
