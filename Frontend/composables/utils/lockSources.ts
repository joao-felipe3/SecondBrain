// Fontes que uma recompensa abre (extensão da Fase 6): o que a pessoa escreve e o que o servidor guarda.

export interface LockSource {
  /** `domain`: site, pela extensão; `app`: nome do programa. */
  matchType: 'domain' | 'app';
  pattern: string;
}

/** 30 min custam 15 moedas; é só uma sugestão. */
const COINS_PER_MINUTE = 0.5;
export const suggestedPrice = (minutes: number) => Math.max(1, Math.round(minutes * COINS_PER_MINUTE));

/** "manga.com, leitor.exe" vira um site e um programa. Quem confere o endereço é o servidor. */
export function parseSources(text: string): LockSource[] {
  return text
    .split(/[\s,;]+/)
    .filter(Boolean)
    .map((pattern) => ({ matchType: /\.exe$/i.test(pattern) ? 'app' : 'domain', pattern }));
}

export const sourcesText = (sources: readonly LockSource[] = []) =>
  sources.map((source) => source.pattern).join(', ');

export const opensYouTube = (sources: readonly LockSource[]) =>
  sources.some(({ pattern }) => /(^|[./])(youtube\.com|youtu\.be)(\/|$)/i.test(pattern));

/** `2026-12-24` como "24/12". */
export const shortDay = (day: string) => day.split('-').reverse().slice(0, 2).join('/');

/** Por que nada está sendo trancado neste computador, ou `null` se está tudo no lugar. */
export function guardianGap(guardian: {
  connected: boolean;
  extension: boolean | null;
  paused: boolean;
}): string | null {
  if (!guardian.connected) return 'O Guardião não está aberto no computador: nada está sendo trancado.';
  if (guardian.paused)
    return 'O Guardião está pausado no computador: nada está sendo trancado até você retomar.';
  if (guardian.extension === false)
    return 'A extensão do navegador não responde: os sites não estão sendo trancados.';
  return null;
}
