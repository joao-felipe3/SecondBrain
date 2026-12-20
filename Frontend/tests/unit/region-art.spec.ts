import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import RegionArtLab from '~/features/hero/components/RegionArtLab.vue';
import { REGION_ART } from '~/features/hero/composables/regionArt';

describe('Arte das regiões 2 a 4 no /hero-lab', () => {
  it('toda peça e todo selo listado tem o arquivo publicado', () => {
    for (const region of REGION_ART) {
      for (const id of Object.keys(region.pieces))
        expect(existsSync(`public/sprites/regions/${region.id}/${id}.webp`), id).toBe(true);
      expect(region.seals).toHaveLength(8);
      for (const id of region.seals)
        expect(existsSync(`public/sprites/regions/selos/${id}.webp`), id).toBe(true);
    }
    expect(existsSync('public/sprites/regions/arquivista-restaurando/idle.webp')).toBe(true);
  });

  it('a galeria troca de região e mostra as peças dela', async () => {
    const lab = mount(RegionArtLab, { global: { stubs: { ActionSpritePlayer: true } } });
    expect(lab.text()).toContain('Livro de Inspeção');
    await lab
      .findAll('button')
      .find((b) => b.text() === 'Ruínas')!
      .trigger('click');
    expect(lab.text()).toContain('Arquivista restaurando');
    expect(lab.text()).not.toContain('Livro de Inspeção');
    lab.unmount();
  });
});
