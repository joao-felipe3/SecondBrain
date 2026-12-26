import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = fileURLToPath(new URL('wait-for-checks.mjs', import.meta.url));
const SHA = 'a'.repeat(40);
const ALWAYS = ['analyze.yml', 'lint.yml', 'security.yml', 'test.yml'];

/** Uma execução como o GitHub a descreve; sem conclusão, ainda está rodando. */
const run = (file, conclusion = 'success') => ({
  name: file,
  path: `.github/workflows/${file}`,
  status: conclusion ? 'completed' : 'in_progress',
  conclusion,
  html_url: `https://github.test/${file}`,
});
const green = ALWAYS.map((file) => run(file));

/** Roda a espera com um GitHub de mentira: uma resposta por consulta, e a última se repete. */
async function decide(answers, head = SHA) {
  let asked = 0;
  const server = createServer((request, response) => {
    if (request.url.endsWith('/git/ref/heads/main')) {
      response.end(JSON.stringify({ object: { sha: head } }));
      return;
    }
    const runs = answers[Math.min(asked, answers.length - 1)];
    asked += 1;
    response.statusCode = runs ? 200 : 502;
    response.end(JSON.stringify({ workflow_runs: runs }));
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');

  const env = {
    ...process.env,
    GITHUB_API_URL: `http://127.0.0.1:${server.address().port}`,
    GITHUB_REPOSITORY: 'dono/app',
    GITHUB_SHA: SHA,
    GITHUB_TOKEN: 'de-mentira',
    POLL_MS: '10',
  };
  const result = await new Promise((resolve) => {
    execFile(process.execPath, [SCRIPT], { env, timeout: 20_000 }, (error, stdout, stderr) =>
      resolve({ code: error ? error.code : 0, output: stdout.trim(), log: stderr, asked }),
    );
  });
  server.close();
  return result;
}

test('publica quando todas passaram, sem esperar por si mesmo', async () => {
  const { code, output, asked } = await decide([[run('build.yml', null), ...green]]);
  assert.deepEqual({ code, output, asked }, { code: 0, output: 'publish=true', asked: 1 });
});

test('espera a que ainda roda e a que ainda não apareceu', async () => {
  const guardian = (conclusion) => run('guardian.yml', conclusion);
  const { code, output, asked, log } = await decide([
    [],
    green.slice(1),
    [...green, guardian(null)],
    [...green, guardian('success')],
  ]);
  assert.deepEqual({ code, output, asked }, { code: 0, output: 'publish=true', asked: 4 });
  assert.match(log, /Esperando: analyze\.yml, lint\.yml, security\.yml, test\.yml\n/);
  assert.match(log, /Esperando: analyze\.yml\n/);
  assert.match(log, /Esperando: guardian\.yml\n/);
});

test('não publica se uma falhou ou foi cancelada, mesmo com outras ainda rodando', async () => {
  for (const conclusion of ['failure', 'cancelled']) {
    const { code, output, log } = await decide([[run('test.yml', conclusion), run('lint.yml', null)]]);
    assert.deepEqual({ code, output }, { code: 1, output: '' });
    assert.match(log, new RegExp(`::error::.*test\\.yml: ${conclusion}`));
  }
});

test('de cada fluxo, vale a execução mais nova', async () => {
  const older = run('test.yml', 'failure');
  assert.equal((await decide([[...green, older]])).output, 'publish=true');
  assert.equal((await decide([[older, ...green]])).code, 1);
});

test('com um commit mais novo na main, quem publica é ele', async () => {
  const { code, output } = await decide([green], 'b'.repeat(40));
  assert.deepEqual({ code, output }, { code: 0, output: '' });
});

test('erro do GitHub não vale como aprovação', async () => {
  const { output, asked, log } = await decide([null, green]);
  assert.deepEqual({ output, asked }, { output: 'publish=true', asked: 2 });
  assert.match(log, /O GitHub não respondeu: 502/);
});

test('as verificações exigidas rodam em todo envio para a main', () => {
  for (const file of ALWAYS) {
    const workflow = readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8');
    assert.match(workflow, /\n {2}push:\r?\n {4}branches:\r?\n {6}- main\r?\n/, file);
    assert.doesNotMatch(workflow, /\n {4}paths(-ignore)?:/, file);
  }
});
