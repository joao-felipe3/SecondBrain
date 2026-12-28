// Instala o app no Ubuntu (WSL) deste computador, ou atualiza a instalação (guia em Project/DEPLOY.md).
// Do `Backend/.env`, leva só o que o app precisa. Mostra os nomes, nunca os valores.
// Uso, na raiz do repositório: node deploy/notebook/install.mjs [distribuição]
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const backend = new URL('../../Backend/', import.meta.url);
const { parse } = createRequire(new URL('package.json', backend))('dotenv');

const NEEDED =
  /^(MONGODB_|GEMINI_|GOOGLE_API_KEY$|AI_|VAPID_|GITHUB_WEBHOOK_SECRET$|HEARTBEAT_URL$|BACKUP_(PASSPHRASE|KEEP_DAYS)$|CPM_|WBS_|ROLLING_WAVE_|BARD_|MENTOR_)/;
// registro detalhado é do desenvolvimento, e pode citar tarefas
const DETAILED_LOG = /DEBUG|VERBOSE/;

const wanted = Object.entries(parse(readFileSync(new URL('.env', backend)))).filter(
  ([name, value]) => value && NEEDED.test(name) && !DETAILED_LOG.test(name),
);
const broken = wanted.filter(([, value]) => /[\r\n]/.test(value)).map(([name]) => name);
if (broken.length) throw new Error(`Valor com quebra de linha: ${broken.join(', ')}`);

// a conta de serviço do Firebase (avisos do app Android) vem do arquivo, fora do git
const firebase = new URL('firebase-service-account.json', backend);
if (existsSync(firebase)) {
  wanted.push(['FCM_SERVICE_ACCOUNT', readFileSync(firebase).toString('base64')]);
}

// a pasta é a de dentro do contêiner; onde ela fica no computador, quem diz é o compose.yml
const hasBackup = wanted.some(([name]) => name === 'BACKUP_PASSPHRASE');
if (hasBackup) wanted.push(['BACKUP_DIR', '/backups']);

const distro = process.argv[2] ?? 'Ubuntu-22.04';
const here = fileURLToPath(new URL('.', import.meta.url));
const { status, stderr } = spawnSync(
  'wsl.exe',
  ['-d', distro, '-u', 'root', '--cd', here, '--exec', 'sh', 'install.sh'],
  { input: wanted.map(([name, value]) => `${name}=${value}\n`).join('') },
);
if (status !== 0) throw new Error(`A instalação no Ubuntu falhou: ${stderr}`);
console.log(`Copiadas ${wanted.length} variáveis: ${wanted.map(([name]) => name).join(', ')}`);
if (!hasBackup) console.log('Sem BACKUP_PASSPHRASE no Backend/.env, a cópia diária fica desligada.');
