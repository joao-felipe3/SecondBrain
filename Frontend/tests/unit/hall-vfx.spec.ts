import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount } from '@vue/test-utils';
import GuildVfxLayer from '~/features/hall/components/GuildVfxLayer.vue';

const root = (p: string) => resolve(process.cwd(), p);

describe('GuildVfxLayer: animação das chamas do Saguão', () => {
  it('renderiza sprites de tochas, velas e lareira', () => {
    const wrapper = mount(GuildVfxLayer);
    expect(wrapper.findAll('.fire-sprite').length).toBeGreaterThan(15);
    expect(wrapper.findAll('.candle-flame .fire-sprite').length).toBeGreaterThan(2);
    expect(wrapper.find('.hearth-flames .fire-sprite').exists()).toBe(true);
  });

  it('usa 16 quadros (jump-none) e não congela chamas com prefers-reduced-motion', () => {
    // o CSS da camada fica no arquivo ao lado do componente
    const css = readFileSync(root('features/hall/components/GuildVfxLayer.css'), 'utf-8');
    const strip = readFileSync(root('assets/css/fire-strip.css'), 'utf-8');
    expect(strip).toContain('steps(16, jump-none)');
    expect(css + strip).not.toMatch(/@media\s*\(prefers-reduced-motion:\s*reduce\)/);
  });
});
