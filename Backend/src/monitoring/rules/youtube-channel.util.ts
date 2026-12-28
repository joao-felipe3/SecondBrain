import { BadRequestException } from '@nestjs/common';

const HANDLE = /^@[a-z0-9._-]{3,30}$/i;
const CHANNEL_ID = /^UC[a-zA-Z0-9_-]{22}$/;

/** Guarda apenas um handle ou ID que o usuário cadastrou, nunca o canal aberto no computador. */
export function normalizeYoutubeChannel(raw: string): string {
  let value = raw.trim();
  if (/^(?:www\.)?youtube\.com\//i.test(value)) value = `https://${value}`;
  if (/^https?:\/\//i.test(value)) {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new BadRequestException('Informe um canal do YouTube, como youtube.com/@canal.');
    }
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com'].includes(url.hostname.toLowerCase())) {
      throw new BadRequestException('O endereço precisa ser de um canal do YouTube.');
    }
    const handle = url.pathname.match(/^\/(@[^/]+)(?:\/|$)/)?.[1];
    const id = url.pathname.match(/^\/channel\/([^/]+)(?:\/|$)/)?.[1];
    value = handle ?? id ?? '';
  }

  if (HANDLE.test(value)) return value.toLowerCase();
  if (CHANNEL_ID.test(value)) return value;
  throw new BadRequestException('Use um handle (@canal) ou ID de canal do YouTube (UC…).');
}

export function normalizeYoutubeChannels(raw: readonly string[]): string[] {
  return [...new Set(raw.map(normalizeYoutubeChannel))];
}
