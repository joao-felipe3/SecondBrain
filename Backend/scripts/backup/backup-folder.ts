import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';
import type { mongo } from 'mongoose';
import { type CollectionSummary, dumpDatabase, verifyBackupFile } from './backup-database';
import { writeBackupFile } from './backup-file';

export const DEFAULT_KEEP_DAYS = 30;
/** Por mais velhas que sejam, as últimas cópias ficam: uma rotina parada não pode apagar tudo. */
export const ALWAYS_KEEP = 7;

const NAME = /^secondbrain-(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})Z\.sbbackup$/;

export function backupName(at: Date): string {
  return `secondbrain-${at.toISOString().slice(0, 19).replaceAll(':', '')}Z.sbbackup`;
}

function dateOf(name: string): Date | undefined {
  const parts = NAME.exec(name)?.slice(1).map(Number);
  return parts && new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], parts[3], parts[4], parts[5]));
}

/** Os backups da pasta, do mais novo ao mais velho. Outros arquivos são ignorados. */
export async function listBackups(folder: string): Promise<string[]> {
  return (await readdir(folder))
    .filter((name) => dateOf(name))
    .sort()
    .reverse();
}

export function expiredBackups(newestFirst: string[], keepDays: number, now: Date): string[] {
  const limit = now.getTime() - keepDays * 86_400_000;
  return newestFirst.slice(ALWAYS_KEEP).filter((name) => (dateOf(name)?.getTime() ?? Infinity) < limit);
}

export interface BackupResult {
  path: string;
  collections: CollectionSummary[];
  removed: string[];
}

/** Cria um backup, abre de novo para conferir e só então apaga os vencidos. */
export async function createBackup(
  db: mongo.Db,
  folder: string,
  passphrase: string,
  keepDays: number,
  now: Date = new Date(),
): Promise<BackupResult> {
  await mkdir(folder, { recursive: true });
  const name = backupName(now);
  const path = join(folder, name);
  // com outro nome até ser conferido: um arquivo pela metade nunca parece um backup
  const partial = `${path}.incompleto`;
  let collections: CollectionSummary[];
  try {
    await writeBackupFile(partial, passphrase, dumpDatabase(db));
    ({ collections } = await verifyBackupFile(partial, passphrase));
    await rename(partial, path);
  } catch (error) {
    await rm(partial, { force: true });
    throw error;
  }
  const removed = expiredBackups(await listBackups(folder), keepDays, now);
  for (const old of removed) await rm(join(folder, old));
  return { path, collections, removed };
}
