// Fontes que uma recompensa abre (extensão da Fase 6): o que a pessoa escreve e o que o servidor guarda.

export interface LockSource {
  /** `domain`: site, pela extensão; `app`: nome do programa. */
  matchType: 'domain' | 'app';
  pattern: string;
}

/** O que a pessoa quer com o hábito que a recompensa abre: manter como está ou diminuir um pouco. */
export type HabitGoal = 'keep' | 'reduce';

/** Moedas por minuto; é só uma sugestão (30 min para manter = 30; 20 min para diminuir = 25). */
const COINS_PER_MINUTE: Record<HabitGoal, number> = { keep: 1, reduce: 1.25 };
export const suggestedPrice = (minutes: number, goal: HabitGoal) =>
  Math.max(1, Math.round(minutes * COINS_PER_MINUTE[goal]));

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
