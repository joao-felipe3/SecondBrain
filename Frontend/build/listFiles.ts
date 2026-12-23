import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

/** Todos os arquivos de `dir`, em caminho relativo com `/`. */
export function listFiles(dir: string, base = ''): Array<{ path: string; bytes: number }> {
  return readdirSync(join(dir, base)).flatMap((name) => {
    const path = base ? `${base}/${name}` : name;
    const info = statSync(join(dir, path));
    return info.isDirectory() ? listFiles(dir, path) : [{ path, bytes: info.size }];
  });
}
