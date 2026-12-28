// Fontes que uma recompensa abre (extensão da Fase 6): o que a pessoa escreve e o que o servidor guarda.

export interface LockSource {
  /** `domain`: site, `app`: programa, `youtube-channel`: handle ou ID de canal. */
  matchType: 'domain' | 'app' | 'youtube-channel';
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
    .map((pattern) => {
      const channel = youtubeChannelPattern(pattern);
      return channel
        ? { matchType: 'youtube-channel', pattern: channel }
        : { matchType: /\.exe$/i.test(pattern) ? 'app' : 'domain', pattern };
    });
}

export const sourcesText = (sources: readonly LockSource[] = []) =>
  sources
    .map((source) =>
      source.matchType === 'youtube-channel'
        ? `youtube.com/${source.pattern.startsWith('@') ? source.pattern : `channel/${source.pattern}`}`
        : source.pattern,
    )
    .join(', ');

export const opensYouTube = (sources: readonly LockSource[]) =>
  sources.some(
    ({ matchType, pattern }) =>
      matchType === 'domain' && /(^|[./])(youtube\.com|youtu\.be)(\/|$)/i.test(pattern),
  );

function youtubeChannelPattern(input: string): string | null {
  let value = input.trim();
  if (/^(?:www\.)?youtube\.com\//i.test(value)) value = `https://${value}`;
  if (/^https?:\/\//i.test(value)) {
    try {
      const url = new URL(value);
      if (!['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname.toLowerCase())) {
        return null;
      }
      const handle = url.pathname.match(/^\/(@[^/]+)(?:\/|$)/)?.[1];
      const id = url.pathname.match(/^\/channel\/([^/]+)(?:\/|$)/)?.[1];
      value = handle ?? id ?? '';
    } catch {
      return null;
    }
  }
  if (/^@[a-z0-9._-]{3,30}$/i.test(value)) return value.toLowerCase();
  if (/^UC[a-zA-Z0-9_-]{22}$/.test(value)) return value;
  return null;
}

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
