import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mongo } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { restoreDatabase, verifyBackupFile } from '../../../scripts/backup/backup-database';
import {
  ALWAYS_KEEP,
  backupName,
  createBackup,
  expiredBackups,
} from '../../../scripts/backup/backup-folder';

jest.setTimeout(120_000);

const SECRET = 'uma senha de backup bem comprida';
const { BSON } = mongo;

describe('backup do banco', () => {
  let server: MongoMemoryServer;
  let client: mongo.MongoClient;
  let source: mongo.Db;
  let folder: string;
  let targets = 0;
  const emptyDb = () => client.db(`destino${++targets}`);

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    client = await new mongo.MongoClient(server.getUri()).connect();
    source = client.db('origem');
    await source.collection('tipos').insertMany([
      {
        data: new Date('2026-12-22T10:00:00Z'),
        id: new BSON.ObjectId(),
        inteiro: new BSON.Int32(5),
        real: new BSON.Double(5),
        longo: BSON.Long.fromString('9007199254740993'),
        decimal: BSON.Decimal128.fromString('0.10'),
        binario: new BSON.Binary(Buffer.from([0, 1, 255])),
        regra: new BSON.BSONRegExp('^a', 'i'),
        texto: 'ação 🗡️',
        nulo: null,
        lista: [1, [2, { z: 1, a: 2 }]],
      },
      { _id: 'id de texto' as never, vazio: {} },
    ]);
    // passa de um lote, e os registros atravessam os pedaços lidos do arquivo
    await source
      .collection('muitos')
      .insertMany(Array.from({ length: 1203 }, (_, i) => ({ i, texto: 'x'.repeat(i) })));
    await source.collection('muitos').createIndex({ i: 1 }, { unique: true, name: 'unico' });
    await source.createCollection('vazia');
    await source
      .collection('vazia')
      .createIndex({ em: 1 }, { expireAfterSeconds: 60, partialFilterExpression: { ativo: true } });
  });
  afterAll(async () => {
    await client.close();
    await server.stop();
  });
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), 'sb-backup-'));
  });
  afterEach(() => rm(folder, { recursive: true, force: true }));

  const backup = () => createBackup(source, folder, SECRET, 30);

  it('restaura num banco vazio com os mesmos tipos, contagens e índices', async () => {
    const { path, collections } = await backup();
    expect(collections.map((c) => [c.name, c.count])).toEqual([
      ['muitos', 1203],
      ['tipos', 2],
      ['vazia', 0],
    ]);
    const target = emptyDb();
    await restoreDatabase(path, SECRET, target);

    const raw = (db: mongo.Db) =>
      db.collection('tipos').find({}, { raw: true }).sort({ _id: 1 }).toArray();
    expect(await raw(target)).toEqual(await raw(source));
    for (const name of ['muitos', 'vazia']) {
      expect(await target.collection(name).listIndexes().toArray()).toEqual(
        await source.collection(name).listIndexes().toArray(),
      );
    }
  });

  it('o arquivo não mostra os dados', async () => {
    const { path } = await backup();
    const bytes = await readFile(path);
    expect(bytes.includes('tipos')).toBe(false);
    expect(bytes.includes('id de texto')).toBe(false);
  });

  it('senha errada, arquivo cortado ou alterado: recusa e não grava nada', async () => {
    const { path } = await backup();
    const good = await readFile(path);
    const target = emptyDb();
    await expect(restoreDatabase(path, `${SECRET}!`, target)).rejects.toThrow(/senha está errada/);

    const flipped = Buffer.from(good);
    flipped[Math.floor(good.length / 2)] ^= 1;
    for (const bad of [flipped, good.subarray(0, good.length - 40), good.subarray(0, 20)]) {
      await writeFile(path, bad);
      await expect(restoreDatabase(path, SECRET, target)).rejects.toThrow(/danificado|incompleto/);
    }
    await writeFile(path, 'x'.repeat(200));
    await expect(restoreDatabase(path, SECRET, target)).rejects.toThrow(/não é um backup/);
    expect(await target.listCollections().toArray()).toEqual([]);
  });

  it('não restaura por cima de um banco com dados', async () => {
    const { path } = await backup();
    await expect(restoreDatabase(path, SECRET, source)).rejects.toThrow(/não está vazio/);
    expect(await source.collection('muitos').countDocuments()).toBe(1203);
  });

  it('se a leitura falha no meio, não sobra arquivo e nenhum backup antigo é apagado', async () => {
    const old = backupName(new Date('2020-01-01T00:00:00Z'));
    await writeFile(join(folder, old), 'antigo');
    await expect(createBackup(emptyDb(), folder, SECRET, 1)).rejects.toThrow(/vazio/);
    expect(await readdir(folder)).toEqual([old]);
  });

  it('apaga só os vencidos, sempre guarda os últimos e não toca em outros arquivos', async () => {
    const day = (n: number) => new Date(Date.UTC(2026, 0, n, 6));
    const names = Array.from({ length: 40 }, (_, i) => backupName(day(i + 1))).reverse();
    const expired = expiredBackups(names, 30, day(40));
    expect(expired).toEqual(names.slice(31));
    expect(expiredBackups(names, 30, day(400))).toHaveLength(40 - ALWAYS_KEEP);

    await writeFile(join(folder, 'minhas-fotos.zip'), 'fica');
    for (const name of names) await writeFile(join(folder, name), 'x');
    const { removed, path } = await createBackup(source, folder, SECRET, 30, day(41));
    expect(removed).toEqual(names.slice(30));
    const left = await readdir(folder);
    expect(left).toContain('minhas-fotos.zip');
    expect(left).toHaveLength(32);
    await expect(verifyBackupFile(path, SECRET)).resolves.toBeDefined();
  });
});
