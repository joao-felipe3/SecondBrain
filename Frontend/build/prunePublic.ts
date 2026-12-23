// Rede de segurança na saída do build: as fontes da arte moram em `art-source/` (fora de `public/`), mas se um PNG
// grande ou um atalho forem parar em `public/` por engano, o Nitro os copiaria para `.output/public`. Aqui eles são
// apagados da saída (não do repositório). O que o app de fato usa é referenciado como `.webp`.
import { rmSync } from 'node:fs';
import { join, posix } from 'node:path';
import { listFiles } from './listFiles';

/** arquivos de atalho e lixo de sistema que não pertencem a um servidor */
const JUNK = /\.lnk$|(^|\/)(thumbs\.db|desktop\.ini|\.ds_store)$/i;

/**
 * Este arquivo, em caminho relativo a `public` e com `/`, é fonte de arte ou lixo?
 * - PNGs direto em `imagens/` (as cenas grandes; o app carrega as versões `.webp`);
 * - atalhos `.lnk` e arquivos de sistema.
 */
export function isPipelineSource(relPath: string): boolean {
  if (JUNK.test(relPath)) return true;
  if (!/\.png$/i.test(relPath)) return false;
  return posix.dirname(relPath) === 'imagens';
}

/** Apaga de `dir` (a cópia de `public` no build) as fontes da arte. Devolve quantos arquivos e bytes saíram. */
export function prunePublicDir(dir: string): { removed: number; bytes: number } {
  let removed = 0;
  let bytes = 0;
  for (const file of listFiles(dir)) {
    if (!isPipelineSource(file.path)) continue;
    bytes += file.bytes;
    rmSync(join(dir, file.path));
    removed += 1;
  }
  return { removed, bytes };
}
