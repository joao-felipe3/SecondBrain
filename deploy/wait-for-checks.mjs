// Espera as outras verificações deste commit no GitHub: escreve `publish=true` se todas passaram e
// termina com erro se uma falhou. Roda no build.yml, antes de a imagem virar a versão em uso.
// O limite de tempo é o do trabalho.
import { basename } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';

const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_SHA, GITHUB_TOKEN, POLL_MS = '20000' } = process.env;

// rodam em todo envio para a `main`: enquanto uma não aparece na resposta, nada está aprovado
const ALWAYS = ['analyze.yml', 'lint.yml', 'security.yml', 'test.yml'];
const PASSED = ['success', 'skipped'];

async function github(path) {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}/${path}`, {
    headers: { authorization: `Bearer ${GITHUB_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`${response.status} em ${path}`);
  return response.json();
}

for (; ; await sleep(Number(POLL_MS))) {
  let head;
  let runs;
  try {
    head = (await github('git/ref/heads/main')).object.sha;
    const query = `head_sha=${GITHUB_SHA}&branch=main&event=push&per_page=100`;
    runs = (await github(`actions/runs?${query}`)).workflow_runs;
  } catch (error) {
    console.error(`O GitHub não respondeu: ${error.message}`);
    continue;
  }

  // sem isto, um commit antigo que demorou, ou foi repetido, tiraria do ar uma versão mais nova
  if (head !== GITHUB_SHA) {
    console.error('A main já tem um commit mais novo: quem publica é ele.');
    break;
  }

  const checks = new Map(ALWAYS.map((file) => [file, {}]));
  // a lista vem da mais nova para a mais antiga, e de cada fluxo vale a mais nova
  for (const run of runs.reverse()) checks.set(basename(run.path), run);
  checks.delete('build.yml'); // é este fluxo, que só termina depois de publicar

  const failed = [...checks.values()].filter(
    ({ status, conclusion }) => status === 'completed' && !PASSED.includes(conclusion),
  );
  if (failed.length) {
    for (const { name, conclusion, html_url } of failed) {
      console.error(`::error::Versão não publicada. ${name}: ${conclusion} (${html_url})`);
    }
    process.exitCode = 1;
    break;
  }

  const waiting = [...checks].filter(([, { status }]) => status !== 'completed').map(([file]) => file);
  if (!waiting.length) {
    console.log('publish=true');
    break;
  }
  console.error(`Esperando: ${waiting.join(', ')}`);
}
