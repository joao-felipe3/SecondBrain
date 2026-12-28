import { normalizeYoutubeChannel, normalizeYoutubeChannels } from '@src/monitoring/rules/youtube-channel.util';
import { cleanLockSources } from '@src/gamification/rules/lock-source-input.util';

describe('canais do YouTube cadastrados (RF23–RF24)', () => {
  it('normaliza handles e URLs de canal, preservando IDs', () => {
    expect(normalizeYoutubeChannel('https://www.youtube.com/@Study.Canal/videos')).toBe('@study.canal');
    expect(normalizeYoutubeChannel('UCabcdefghijABCDEFGHIJ12')).toBe('UCabcdefghijABCDEFGHIJ12');
    expect(normalizeYoutubeChannels(['@Study.Canal', '@study.canal'])).toEqual(['@study.canal']);
  });

  it('não aceita páginas de vídeo, domínios externos nem identificadores ambíguos', () => {
    for (const value of [
      'https://www.youtube.com/watch?v=abc',
      'https://example.com/@channel',
      '@x',
    ]) {
      expect(() => normalizeYoutubeChannel(value)).toThrow();
    }
  });

  it('trata o canal como fonte própria e deduplica suas variantes', () => {
    expect(
      cleanLockSources([
        { matchType: 'youtube-channel', pattern: 'youtube.com/@Study.Canal' },
        { matchType: 'youtube-channel', pattern: '@study.canal' },
      ]),
    ).toEqual([{ matchType: 'youtube-channel', pattern: '@study.canal' }]);
  });
});
