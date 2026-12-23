// Um liga/desliga que vale só neste aparelho (som, vibração): fica no `localStorage`, não na conta.

/** Sem o `localStorage` (SSR ou bloqueado) vale o padrão. */
export function readDeviceFlag(key: string, fallback: boolean): boolean {
  if (typeof window === 'undefined') return fallback;
  try {
    const saved = window.localStorage.getItem(key);
    return saved === null ? fallback : saved === '1';
  } catch {
    return fallback;
  }
}

export function saveDeviceFlag(key: string, value: boolean) {
  try {
    window.localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // sem localStorage: vale até recarregar a página
  }
}
