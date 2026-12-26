/**
 * Backup do banco, criptografado (Fase 17, Fatia 4). Guia: `Project/BACKUP.md`.
 *
 *   npm run backup                        cria um backup do banco do `.env`, só lendo
 *   npm run backup:test                   restaura o mais novo num banco descartável, neste computador, e confere
 *   npm run backup:restore -- <arquivo>   restaura no banco vazio de `RESTORE_MONGODB_URI`
 *   npm run testdb:copy                   troca o banco de teste por uma cópia do banco do `.env`, só lendo este
 */
import { existsSync } from 'node:fs';
import { stat } from 'node:fs/promises';
import { join } from 'node:path';
import { mongo } from 'mongoose';
import { backupKeepDays, backupPassphrase, requiredEnv } from '../src/backup/backup-config';
import { type CollectionSummary, restoreDatabase } from '../src/backup/backup-database';
import { createBackup, listBackups } from '../src/backup/backup-folder';
import { copyToTestDatabase } from '../src/backup/copy-database';

async function withDatabase<T>(uri: string, run: (db: mongo.Db) => Promise<T>): Promise<T> {
  const client = new mongo.MongoClient(uri, { serverSelectionTimeoutMS: 15_000, family: 4 });
  try {
    await client.connect();
    return await run(client.db());
  } finally {
    await client.close();
  }
}

function report(collections: CollectionSummary[]): void {
  for (const { name, count } of collections) console.log(`  ${name}: ${count}`);
  const total = collections.reduce((sum, c) => sum + c.count, 0);
  console.log(`  ${collections.length} coleções, ${total} registros`);
}

async function create(): Promise<void> {
  const secret = backupPassphrase();
  const folder = requiredEnv('BACKUP_DIR');
  const result = await withDatabase(requiredEnv('MONGODB_URI'), (db) =>
    createBackup(db, folder, secret, backupKeepDays()),
  );
  report(result.collections);
  const megabytes = (await stat(result.path)).size / 1024 / 1024;
  console.log(`Backup criado e conferido: ${result.path} (${megabytes.toFixed(1)} MB)`);
  if (result.removed.length) console.log(`Backups vencidos apagados: ${result.removed.length}`);
}

async function test(): Promise<void> {
  const secret = backupPassphrase();
  const folder = requiredEnv('BACKUP_DIR');
  const [newest] = await listBackups(folder);
  if (!newest) throw new Error('Não há backup na pasta.');
  const { MongoMemoryServer } = await import('mongodb-memory-server');
  const server = await MongoMemoryServer.create();
  try {
    report(
      await withDatabase(server.getUri('teste'), (db) =>
        restoreDatabase(join(folder, newest), secret, db),
      ),
    );
  } finally {
    await server.stop();
  }
  console.log(`${newest} restaura por inteiro. O banco descartável foi apagado.`);
}

async function restore(file: string | undefined): Promise<void> {
  if (!file) throw new Error('Diga qual arquivo restaurar: npm run backup:restore -- <arquivo>');
  const secret = backupPassphrase();
  await withDatabase(requiredEnv('RESTORE_MONGODB_URI'), async (db) => {
    console.log(`Restaurando no banco "${db.databaseName}"...`);
    report(await restoreDatabase(file, secret, db));
  });
  console.log('Restauração concluída e conferida.');
}

async function copy(): Promise<void> {
  console.log('Copiando para o banco de teste. Pode levar alguns minutos...');
  const { name, collections } = await withDatabase(requiredEnv('MONGODB_URI'), copyToTestDatabase);
  report(collections);
  console.log(`Banco "${name}" pronto e conferido. Se o Backend estiver ligado, reinicie.`);
}

async function main(): Promise<void> {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const [command, file] = process.argv.slice(2);
  if (command === 'create') return create();
  if (command === 'test') return test();
  if (command === 'restore') return restore(file);
  if (command === 'copy') return copy();
  throw new Error('Comando desconhecido.');
}

main().catch((error: unknown) => {
  console.error(`Falhou: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
