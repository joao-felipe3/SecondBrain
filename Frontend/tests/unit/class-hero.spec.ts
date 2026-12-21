import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CLASS_HEROES, heroManifestOf } from '~/features/hero/composables/classHero';

describe('visual do herói por classe', () => {
  it('cada classe tem o seu herói, com a folha no disco', () => {
    for (const id of Object.keys(CLASS_HEROES) as (keyof typeof CLASS_HEROES)[]) {
      expect(existsSync(resolve(__dirname, `../../public${heroManifestOf(id)}`))).toBe(true);
    }
    expect(new Set(Object.values(CLASS_HEROES)).size).toBe(4);
  });

  it('sem personagem carregado, mostra o Aventureiro', () => {
    expect(heroManifestOf()).toBe('/sprites/hero/aprendiz-pl/manifest.json');
  });
});
