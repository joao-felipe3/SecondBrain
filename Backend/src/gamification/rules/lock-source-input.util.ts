import { BadRequestException } from '@nestjs/common';
import { normalizeSources } from '../../monitoring/rules/dopamine-sources.util';
import { fixedAllowlistItems } from '../../monitoring/rules/focus-contract.util';
import { normalizeYoutubeChannel } from '../../monitoring/rules/youtube-channel.util';
import type { LockSource } from './source-lock.util';
import { sourceKey } from './source-lock.util';

const bare = (app: string) => app.replace(/\.exe$/, '');
const BROWSERS = new Set(['chrome', 'msedge', 'firefox', 'brave', 'opera', 'vivaldi']);

const isInside = (host: string, domain: string) => host === domain || host.endsWith(`.${domain}`);

function isEssential({ matchType, pattern }: LockSource): boolean {
  return fixedAllowlistItems().some(
    (item) =>
      item.matchType === matchType &&
      (matchType === 'app' ? bare(item.pattern) === bare(pattern) : isInside(pattern, item.pattern)),
  );
}

/** Limpa as fontes de uma recompensa e recusa o que nunca pode ser trancado (RF3). */
export function cleanLockSources(raw: readonly LockSource[]): LockSource[] {
  const seen = new Set<string>();
  const sources = raw
    .map((source): LockSource => {
      if (source.matchType === 'youtube-channel') {
        return { matchType: source.matchType, pattern: normalizeYoutubeChannel(source.pattern) };
      }
      const matchType: 'domain' | 'app' = source.matchType === 'app' ? 'app' : 'domain';
      const [normalized] = normalizeSources([{ matchType, pattern: source.pattern }]);
      return { matchType, pattern: normalized.pattern };
    })
    .filter((source) => {
      const key = sourceKey(source);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  for (const source of sources) {
    if (isEssential(source)) {
      throw new BadRequestException(`"${source.pattern}" é essencial e nunca pode ser trancado.`);
    }
    if (source.matchType === 'app' && BROWSERS.has(bare(source.pattern))) {
      throw new BadRequestException('Escolha o site, e não o navegador inteiro.');
    }
  }
  return sources;
}
