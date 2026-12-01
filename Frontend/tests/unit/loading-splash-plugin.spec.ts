import { describe, expect, it, vi } from 'vitest';

vi.mock('nitropack/runtime', () => ({
  defineNitroPlugin: (fn: unknown) => fn,
}));

import { injectLoadingSplash } from '~/server/plugins/loading-splash';

describe('loading-splash Nitro plugin', () => {
  it('injeta estilo, HTML do splash e minigame inline antes da hidratação do Nuxt', () => {
    const html = { head: [] as string[], bodyPrepend: [] as string[] };
    injectLoadingSplash(html);

    expect(html.head).toHaveLength(1);
    expect(html.head[0]).toContain('#guild-instant-splash');
    expect(html.bodyPrepend).toHaveLength(1);
    expect(html.bodyPrepend[0]).toContain('id="guild-instant-splash"');
    expect(html.bodyPrepend[0]).toContain('id="gs-canvas"');
    expect(html.bodyPrepend[0]).toContain('window.__GUILD_SPLASH__');
  });
});
