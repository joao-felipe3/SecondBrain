import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { mongo } from 'mongoose';
import { isTestDatabase, testDatabaseName } from '../config/database';
import { type CollectionSummary, dumpDatabase, restoreDatabase } from './backup-database';
import { writeBackupFile } from './backup-file';

/** O que liga o app aos aparelhos da pessoa: copiado, um teste poderia avisar o celular ou aceitar o Guardião dela. */
const LEFT_OUT = new Set(['auth_sessions', 'device_credentials', 'outside_keys', 'push_subscriptions']);

/** O Atlas grátis guarda 512 MB somando os bancos. Cheio, ele recusa gravar também no de uso. */
const MAX_MB = 200;

/** Troca tudo o que há no banco de teste por uma cópia do banco de uso, que só é lido. */
export async function copyToTestDatabase(
  real: mongo.Db,
): Promise<{ name: string; collections: CollectionSummary[] }> {
  const { databaseName } = real;
  if (isTestDatabase(databaseName)) throw new Error(`"${databaseName}" já é um banco de teste.`);
  const { dataSize, indexSize } = (await real.stats()) as { dataSize: number; indexSize: number };
  const megabytes = (dataSize + indexSize) / 1024 / 1024;
  if (megabytes > MAX_MB) {
    throw new Error(
      `O banco de uso tem ${megabytes.toFixed(0)} MB. A cópia poderia lotar o Atlas grátis.`,
    );
  }
  const test = real.client.db(testDatabaseName(databaseName));
  const folder = await mkdtemp(join(tmpdir(), 'secondbrain-copia-'));
  const file = join(folder, 'copia');
  // ninguém guarda esta senha: o arquivo só existe durante a cópia
  const passphrase = randomBytes(32).toString('hex');
  try {
    await writeBackupFile(file, passphrase, dumpDatabase(real, LEFT_OUT));
    // uma por uma: quem só pode ler e gravar não tem permissão para apagar o banco inteiro
    for (const { name } of await test.listCollections().toArray()) await test.dropCollection(name);
    return { name: test.databaseName, collections: await restoreDatabase(file, passphrase, test) };
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
}
