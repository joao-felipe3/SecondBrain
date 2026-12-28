import { BadRequestException } from '@nestjs/common';

/** Categorias de fontes de dopamina do Guardião (Fase 13, item 3). Os ids vão nos sinais; os nomes, na tela. */
export const DOPAMINE_CATEGORY_IDS = ['social', 'short-video', 'games', 'news', 'shopping'] as const;
export type DopamineCategoryId = (typeof DOPAMINE_CATEGORY_IDS)[number];

export const DOPAMINE_CATEGORY_LABELS: Record<DopamineCategoryId, string> = {
  social: 'Redes sociais',
  'short-video': 'Vídeo curto',
  games: 'Jogos',
  news: 'Notícias',
  shopping: 'Compras',
};

/** `domain`: site (extensão); `app`: nome do processo; `title`: texto no título da janela (só o computador vê). */
export const DOPAMINE_MATCH_TYPES = ['domain', 'app', 'title'] as const;
export type DopamineMatchType = (typeof DOPAMINE_MATCH_TYPES)[number];

export interface DopamineSource {
  matchType: DopamineMatchType;
  /** Texto simples, não regex: quem compara escapa. */
  pattern: string;
}

export interface DopamineCategoryConfig {
  id: DopamineCategoryId;
  enabled: boolean;
  sources: DopamineSource[];
  /** Cota diária informativa, em minutos; `null` = sem cota. */
  dailyQuotaMinutes: number | null;
}

export const MAX_YOUTUBE_STUDY_CHANNELS = 100;

export const MAX_SOURCES_PER_CATEGORY = 60;
export const MAX_PATTERN_LENGTH = 80;

const domains = (...patterns: string[]): DopamineSource[] =>
  patterns.map((pattern) => ({ matchType: 'domain', pattern }));
const apps = (...patterns: string[]): DopamineSource[] =>
  patterns.map((pattern) => ({ matchType: 'app', pattern }));

/** Ponto de partida, editável. O YouTube fica de fora: também é estudo, e quem quiser acrescenta. */
const DEFAULT_SOURCES: Record<DopamineCategoryId, DopamineSource[]> = {
  social: domains('instagram.com', 'facebook.com', 'x.com', 'reddit.com', 'threads.net'),
  'short-video': domains('tiktok.com', 'kwai.com'),
  games: [
    ...domains('twitch.tv'),
    ...apps('steam.exe', 'epicgameslauncher.exe', 'riotclientservices.exe'),
  ],
  news: domains('g1.globo.com', 'uol.com.br', 'cnnbrasil.com.br'),
  shopping: domains('shopee.com.br', 'mercadolivre.com.br', 'aliexpress.com', 'amazon.com.br'),
};

export const defaultDopamineCategories = (): DopamineCategoryConfig[] =>
  DOPAMINE_CATEGORY_IDS.map((id) => ({
    id,
    enabled: true,
    sources: DEFAULT_SOURCES[id].map((source) => ({ ...source })),
    dailyQuotaMinutes: null,
  }));

const DOMAIN_RE = /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/;

/** Limpa a lista: domínio sem protocolo nem caminho, tudo minúsculo e sem repetição. */
export function normalizeSources(raw: readonly DopamineSource[]): DopamineSource[] {
  const seen = new Set<string>();
  const clean: DopamineSource[] = [];
  for (const { matchType, pattern } of raw) {
    let text = pattern.trim().toLowerCase();
    if (matchType === 'domain') {
      text = text
        .replace(/^https?:\/\//, '')
        .replace(/^www\./, '')
        .split(/[/?#:]/)[0];
      if (!DOMAIN_RE.test(text)) throw new BadRequestException(`"${pattern}" não é um domínio válido.`);
    }
    if (text.length < 2) throw new BadRequestException('Cada fonte precisa de pelo menos 2 letras.');
    const key = `${matchType}:${text}`;
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push({ matchType, pattern: text });
  }
  return clean;
}
