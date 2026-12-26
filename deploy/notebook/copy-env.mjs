// Copia do `Backend/.env` para o Ubuntu (WSL) só o que o app precisa. Mostra os nomes, nunca os valores.
// Uso, na raiz do repositório: node deploy/notebook/copy-env.mjs [distribuição]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const backend = new URL('../../Backend/', import.meta.url);
const { parse } = createRequire(new URL('package.json', backend))('dotenv');

const NEEDED =
  /^(MONGODB_|GEMINI_|GOOGLE_API_KEY$|AI_|VAPID_|GITHUB_WEBHOOK_SECRET$|CPM_|WBS_|ROLLING_WAVE_|BARD_|MENTOR_)/;
// registro detalhado é do desenvolvimento, e pode citar tarefas
const DETAILED_LOG = /DEBUG|VERBOSE/;

const wanted = Object.entries(parse(readFileSync(new URL('.env', backend)))).filter(
  ([name, value]) => value && NEEDED.test(name) && !DETAILED_LOG.test(name),
);
const broken = wanted.filter(([, value]) => /[\r\n]/.test(value)).map(([name]) => name);
if (broken.length) throw new Error(`Valor com quebra de linha: ${broken.join(', ')}`);

const distro = process.argv[2] ?? 'Ubuntu-22.04';
const save =
  'umask 077 && mkdir -p /opt/secondbrain && cat >/opt/secondbrain/app.env.new && mv /opt/secondbrain/app.env.new /opt/secondbrain/app.env';
const { status, stderr } = spawnSync(
  'wsl.exe',
  ['-d', distro, '-u', 'root', '--exec', 'sh', '-c', save],
  {
    input: wanted.map(([name, value]) => `${name}=${value}\n`).join(''),
  },
);
if (status !== 0) throw new Error(`O Ubuntu não gravou o arquivo: ${stderr}`);
console.log(`Copiadas ${wanted.length} variáveis: ${wanted.map(([name]) => name).join(', ')}`);
