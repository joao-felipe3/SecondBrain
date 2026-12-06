#!/usr/bin/env node
/**
 * Aviso de tamanho (F-04 da Fase 7): lista os componentes, páginas, stores e composables acima de MAX_LINES.
 * Só avisa, nunca falha: a meta é quebrar os maiores aos poucos. Rodar com `npm run lint:size`.
 *
 * Fica num script porque o Frontend ainda não tem ESLint configurado (a regra `max-lines` pediria o parser de
 * TypeScript); ver Project/PHASE7_PENDING_DECISIONS.md.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAX_LINES = 400;
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['components', 'features', 'pages', 'stores', 'composables', 'layouts'];
const EXTENSIONS = ['.vue', '.ts'];

function* walk(dir) {
  let entries;
  try {
    entries = readdirSync(dir);
  } catch {
    return;
  }
  for (const name of entries) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) yield* walk(full);
    else if (EXTENSIONS.some((ext) => name.endsWith(ext))) yield full;
  }
}

const big = [];
for (const folder of FOLDERS) {
  for (const file of walk(join(ROOT, folder))) {
    const lines = readFileSync(file, 'utf8').split('\n').length;
    if (lines > MAX_LINES) big.push({ file: relative(ROOT, file).replaceAll('\\', '/'), lines });
  }
}

big.sort((a, b) => b.lines - a.lines);
if (big.length === 0) {
  console.log(`Nenhum arquivo passa de ${MAX_LINES} linhas.`);
} else {
  console.warn(`Aviso: ${big.length} arquivos passam de ${MAX_LINES} linhas (meta do F-04):`);
  for (const { file, lines } of big) console.warn(`  ${String(lines).padStart(5)}  ${file}`);
}
