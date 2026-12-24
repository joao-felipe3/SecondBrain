/**
 * Cria as chaves dos avisos com o app fechado (Web Push) e grava no `Backend/.env` (Fase 17, item 45).
 *
 *   npm run push:keys
 *
 * A chave privada não aparece na tela. Se já houver chaves, nada muda: trocá-las cancelaria os aparelhos já ativados.
 */
import { open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import * as webPush from 'web-push';
import { contactOf, envValue, withEnvValues } from './push/env-keys';

const ENV_FILE = resolve(__dirname, '../.env');

const isMissing = (error: unknown) => (error as NodeJS.ErrnoException).code === 'ENOENT';

async function currentEnv(): Promise<string> {
  try {
    return await readFile(ENV_FILE, 'utf8');
  } catch (error) {
    if (isMissing(error)) return '';
    throw error;
  }
}

/** Lê e grava com o mesmo arquivo aberto: o que mudou nele enquanto a pessoa digitava o contato continua lá. */
async function saveInEnv(values: Record<string, string>): Promise<void> {
  const file = await open(ENV_FILE, 'r+').catch((error: unknown) => {
    if (isMissing(error)) return open(ENV_FILE, 'wx+');
    throw error;
  });
  try {
    const next = withEnvValues(await file.readFile('utf8'), values);
    await file.truncate(0);
    await file.write(next, 0, 'utf8');
  } finally {
    await file.close();
  }
}

async function main(): Promise<void> {
  const text = await currentEnv();
  const existing = [envValue(text, 'VAPID_PUBLIC_KEY'), envValue(text, 'VAPID_PRIVATE_KEY')];
  if (existing.every(Boolean)) {
    console.log(`As chaves já estão em ${ENV_FILE}. Nada mudou.`);
    return;
  }
  if (existing.some(Boolean)) {
    throw new Error('só uma das duas chaves está preenchida. Apague essa linha do .env e rode de novo.');
  }

  let contact = envValue(text, 'VAPID_SUBJECT');
  if (!contact) {
    console.log('O Google, a Apple e a Mozilla entregam os avisos e pedem um contato de quem envia.');
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question('E-mail ou endereço do site (vai junto de cada aviso): ');
    rl.close();
    const valid = contactOf(answer);
    if (!valid) throw new Error('o contato precisa ser um e-mail ou um endereço https://');
    contact = valid;
  }

  const { publicKey, privateKey } = webPush.generateVAPIDKeys();
  await saveInEnv({
    VAPID_PUBLIC_KEY: publicKey,
    VAPID_PRIVATE_KEY: privateKey,
    VAPID_SUBJECT: contact,
  });
  console.log(`Chaves gravadas em ${ENV_FILE}.`);
  console.log('Reinicie o Backend e ative os avisos em Configurações, Jogo.');
}

main().catch((error: unknown) => {
  console.error(`Nada foi gravado: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
