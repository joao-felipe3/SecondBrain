import { createHash } from 'node:crypto';
import { mongo } from 'mongoose';
import { type BackupRecord, readBackupFile, RecordKind } from './backup-file';

const { BSON } = mongo;
type Db = mongo.Db;

export interface CollectionSummary {
  name: string;
  count: number;
  /** Impressão de todos os documentos juntos, sem depender da ordem. */
  digest: string;
}

interface CollectionHeader {
  name: string;
  options: mongo.CreateCollectionOptions;
  indexes: (mongo.IndexDescription & { v?: number; ns?: string })[];
}

/** Junta a impressão de cada documento por XOR: a ordem não importa, e o `_id` impede dois iguais de se anularem. */
class Fingerprint {
  count = 0;
  private readonly total = Buffer.alloc(32);

  add(bson: Uint8Array): void {
    const hash = createHash('sha256').update(bson).digest();
    for (let i = 0; i < hash.length; i++) this.total[i] ^= hash[i];
    this.count++;
  }

  summary(name: string): CollectionSummary {
    return { name, count: this.count, digest: this.total.toString('hex') };
  }
}

/** Os documentos com os bytes que estão no banco, sem passar por objetos do JavaScript. */
function rawDocuments(db: Db, name: string): AsyncIterable<Buffer> {
  return db.collection(name).find({}, { raw: true }) as unknown as AsyncIterable<Buffer>;
}

async function dataCollections(db: Db) {
  const all = (await db.listCollections().toArray()) as mongo.CollectionInfo[];
  const own = all.filter((c) => !c.name.startsWith('system.'));
  // melhor falhar do que dizer que guardou tudo e deixar algo de fora
  const unsupported = own.filter((c) => c.type !== 'collection');
  if (unsupported.length) {
    throw new Error(`O backup ainda não guarda: ${unsupported.map((c) => c.name).join(', ')}.`);
  }
  return own.sort((a, b) => a.name.localeCompare(b.name));
}

/** Lê o banco inteiro, menos as coleções de `leftOut`, sem gravar nada nele. */
export async function* dumpDatabase(
  db: Db,
  leftOut: ReadonlySet<string> = new Set(),
): AsyncGenerator<BackupRecord> {
  const collections: CollectionSummary[] = [];
  for (const { name, options } of await dataCollections(db)) {
    if (leftOut.has(name)) continue;
    const indexes = await db.collection(name).listIndexes().toArray();
    yield { kind: RecordKind.Collection, bson: Buffer.from(BSON.serialize({ name, options, indexes })) };
    const print = new Fingerprint();
    for await (const bson of rawDocuments(db, name)) {
      print.add(bson);
      yield { kind: RecordKind.Document, bson };
    }
    collections.push(print.summary(name));
  }
  if (collections.length === 0) throw new Error('O banco está vazio: confira o endereço.');
  yield {
    kind: RecordKind.Summary,
    bson: Buffer.from(BSON.serialize({ createdAt: new Date(), collections })),
  };
}

/** Percorre o arquivo inteiro e confere o selo, as contagens e as impressões. */
export async function verifyBackupFile(
  path: string,
  passphrase: string,
): Promise<{ createdAt: Date; collections: CollectionSummary[] }> {
  const found: CollectionSummary[] = [];
  let current: { name: string; print: Fingerprint } | undefined;
  let summary: { createdAt: Date; collections: CollectionSummary[] } | undefined;
  for await (const { kind, bson } of readBackupFile(path, passphrase)) {
    if (kind === RecordKind.Document) {
      current?.print.add(bson);
      continue;
    }
    if (current) found.push(current.print.summary(current.name));
    current = undefined;
    if (kind === RecordKind.Collection) {
      current = { name: (BSON.deserialize(bson) as CollectionHeader).name, print: new Fingerprint() };
    } else {
      summary = BSON.deserialize(bson) as typeof summary;
    }
  }
  if (!summary) throw new Error('O backup não chegou ao fim.');
  assertSame(summary.collections, found);
  return summary;
}

function assertSame(expected: CollectionSummary[], actual: CollectionSummary[]): void {
  const byName = new Map(actual.map((c) => [c.name, c]));
  const wrong = expected.filter((c) => {
    const other = byName.get(c.name);
    return other?.count !== c.count || other.digest !== c.digest;
  });
  if (wrong.length || expected.length !== actual.length) {
    throw new Error(
      `Os dados não conferem: ${wrong.map((c) => c.name).join(', ') || 'coleções a mais'}.`,
    );
  }
}

const BATCH_DOCUMENTS = 500;
const BATCH_BYTES = 8 * 1024 * 1024;

/**
 * Restaura num banco vazio e confere cada coleção lendo de volta. Banco com qualquer coleção é recusado: restaurar
 * nunca apaga nem mistura dados.
 */
export async function restoreDatabase(
  path: string,
  passphrase: string,
  db: Db,
): Promise<CollectionSummary[]> {
  // antes de gravar: o arquivo é autêntico e está inteiro
  const { collections } = await verifyBackupFile(path, passphrase);
  if ((await db.listCollections().toArray()).length > 0) {
    throw new Error(`O banco "${db.databaseName}" não está vazio.`);
  }

  const headers: CollectionHeader[] = [];
  let batch: mongo.BSON.Document[] = [];
  let batchBytes = 0;
  const flush = async () => {
    const target = headers.at(-1);
    if (batch.length && target) {
      await db
        .collection(target.name)
        .insertMany(batch, { ordered: false, bypassDocumentValidation: true, ignoreUndefined: false });
    }
    batch = [];
    batchBytes = 0;
  };
  for await (const { kind, bson } of readBackupFile(path, passphrase)) {
    if (kind === RecordKind.Document) {
      // sem converter números e expressões: cada valor volta com o tipo que tinha
      batch.push(BSON.deserialize(bson, { promoteValues: false, bsonRegExp: true }));
      batchBytes += bson.length;
      if (batch.length >= BATCH_DOCUMENTS || batchBytes >= BATCH_BYTES) await flush();
      continue;
    }
    await flush();
    if (kind !== RecordKind.Collection) continue;
    const header = BSON.deserialize(bson) as CollectionHeader;
    await db.createCollection(header.name, header.options);
    headers.push(header);
  }

  const restored: CollectionSummary[] = [];
  for (const { name } of headers) {
    const print = new Fingerprint();
    for await (const bson of rawDocuments(db, name)) print.add(bson);
    restored.push(print.summary(name));
  }
  assertSame(collections, restored);

  // só depois da conferência: um índice com prazo (TTL) já apaga registros vencidos
  for (const { name, indexes } of headers) {
    const own = indexes.filter((index) => index.name !== '_id_');
    for (const index of own) {
      // o servidor preenche estes dois; mandados de volta, versões novas do MongoDB recusam o `ns`
      delete index.v;
      delete index.ns;
    }
    if (own.length) await db.collection(name).createIndexes(own);
  }
  return restored;
}
