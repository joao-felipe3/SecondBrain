import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = resolve(__dirname, '../..');
const art = (name: string) => existsSync(resolve(root, `public/imagens/phone/${name}.webp`));

describe('arte do celular', () => {
  it('cada tela de espera pede um recorte que existe', () => {
    const pages = readdirSync(resolve(root, 'pages'), { recursive: true, encoding: 'utf8' });
    const names = pages
      .filter((file) => file.endsWith('.vue'))
      .flatMap((file) => [
        ...readFileSync(resolve(root, 'pages', file), 'utf8').matchAll(/ phone="([^"]+)"/g),
      ])
      .map((match) => match[1]!);

    expect(names.length).toBeGreaterThan(0);
    expect(names.filter((name) => !art(name))).toEqual([]);
  });

  it('o carregamento inicial só pede recortes que existem', () => {
    const source = readFileSync(resolve(root, 'composables/ui/useAppBootstrap.ts'), 'utf8');
    const list = source.match(/PHONE_IMAGES = \[([^\]]+)\]/)![1]!;
    const names = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1]!);

    expect(names.filter((name) => !art(name))).toEqual([]);
  });
});
