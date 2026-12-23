// O que o service worker guarda na instalação para o app abrir sem internet: a casca, o código, a arte do celular e
// o retrato do herói.
// O build escreve a lista em `sw.js`; a versão muda quando qualquer um desses arquivos muda.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles } from './listFiles';

const SHELL = '200.html';
const PLACEHOLDER = /^const BUILD = .*;$/m;
const ESSENTIAL =
  /^(200\.html|manifest\.webmanifest|favicon\.ico|icons\/.+|imagens\/phone\/.+|imagens\/hero\/tier-.+|_nuxt\/.+\.(js|css)|_nuxt\/builds\/meta\/.+\.json)$/;
/** Pedaço grande que a casca não pede (3D, gráficos) só é guardado quando a pessoa abre a tela dele. */
const HEAVY_BYTES = 400 * 1024;

/** Os arquivos de `dir` (a saída do build) que precisam estar no aparelho, em ordem. */
export function precacheFiles(dir: string): string[] {
  const shell = existsSync(join(dir, SHELL)) ? readFileSync(join(dir, SHELL), 'utf8') : '';
  return listFiles(dir)
    .filter(({ path, bytes }) => ESSENTIAL.test(path) && (bytes < HEAVY_BYTES || shell.includes(path)))
    .map(({ path }) => path)
    .sort();
}

/** Escreve a lista no `sw.js` da saída. Pode rodar de novo na mesma pasta. */
export function writePrecache(dir: string): { version: string; count: number } {
  const worker = join(dir, 'sw.js');
  const source = readFileSync(worker, 'utf8');
  if (!PLACEHOLDER.test(source)) throw new Error('sw.js sem a linha `const BUILD = …;`');
  const files = precacheFiles(dir);
  const hash = createHash('sha256').update(source.replace(PLACEHOLDER, ''));
  for (const file of files) hash.update(file).update(readFileSync(join(dir, file)));
  const version = hash.digest('hex').slice(0, 12);
  const build = { version, files: files.map((file) => `/${file}`) };
  writeFileSync(
    worker,
    source.replace(PLACEHOLDER, () => `const BUILD = ${JSON.stringify(build)};`),
  );
  return { version, count: files.length };
}
