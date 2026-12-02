import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isPipelineSource, prunePublicDir } from '~/build/prunePublic';

describe('isPipelineSource', () => {
  it('é fonte de arte: PNGs dos mockups e das cenas grandes, atalhos e lixo de sistema', () => {
    expect(isPipelineSource('images/guild/Entrada-web.png')).toBe(true);
    expect(isPipelineSource('imagens-geradas/tasks-web.PNG')).toBe(true);
    expect(isPipelineSource('imagens/Calendar-expandido.png')).toBe(true);
    expect(isPipelineSource('imagens/entrada-bg-clean.png')).toBe(true);
    expect(isPipelineSource('Frontend - Atalho.lnk')).toBe(true);
    expect(isPipelineSource('imagens/calendar/Thumbs.db')).toBe(true);
  });

  it('não é: o que o app carrega (webp, svg, sons) nem PNGs fora dessas pastas', () => {
    expect(isPipelineSource('imagens/Calendar-expandido.webp')).toBe(false);
    expect(isPipelineSource('images/guild/Entrada-web.webp')).toBe(false);
    expect(isPipelineSource('imagens/calendar/sphere-plate.webp')).toBe(false);
    expect(isPipelineSource('imagens/mural/sword-1.png')).toBe(false);
    expect(isPipelineSource('vfx/door-spritesheet.webp')).toBe(false);
    expect(isPipelineSource('vfx/hall-life/x/y.png')).toBe(false);
    expect(isPipelineSource('svg/sign.svg')).toBe(false);
    expect(isPipelineSource('favicon.ico')).toBe(false);
  });
});

describe('prunePublicDir', () => {
  let dir = '';
  const put = (rel: string, size = 10) => {
    const file = join(dir, rel);
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, Buffer.alloc(size));
  };

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'prune-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('apaga só as fontes e conta o que saiu', () => {
    put('imagens/Calendar-expandido.png', 100);
    put('imagens/Calendar-expandido.webp', 20);
    put('images/guild/a.png', 50);
    put('imagens-geradas/b.png', 30);
    put('Frontend - Atalho.lnk', 5);
    put('vfx/door-spritesheet.webp', 7);

    expect(prunePublicDir(dir)).toEqual({ removed: 4, bytes: 185 });
    expect(existsSync(join(dir, 'imagens/Calendar-expandido.webp'))).toBe(true);
    expect(existsSync(join(dir, 'vfx/door-spritesheet.webp'))).toBe(true);
    expect(existsSync(join(dir, 'imagens/Calendar-expandido.png'))).toBe(false);
    expect(existsSync(join(dir, 'images/guild/a.png'))).toBe(false);
    expect(existsSync(join(dir, 'Frontend - Atalho.lnk'))).toBe(false);
  });

  it('sem nada para podar, não mexe em nada', () => {
    put('imagens/a.webp');
    expect(prunePublicDir(dir)).toEqual({ removed: 0, bytes: 0 });
  });
});
