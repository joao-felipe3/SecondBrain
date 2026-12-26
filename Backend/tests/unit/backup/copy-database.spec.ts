import { readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { mongo } from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { copyToTestDatabase } from '@src/backup/copy-database';

jest.setTimeout(120_000);

describe('cópia para o banco de teste', () => {
  let server: MongoMemoryServer;
  let client: mongo.MongoClient;
  let real: mongo.Db;
  let test: mongo.Db;

  const contents = async (db: mongo.Db) => {
    const names = (await db.listCollections().toArray()).map(({ name }) => name).sort();
    const entries = names.map(async (name) => [name, await db.collection(name).find().toArray()]);
    return Object.fromEntries(await Promise.all(entries)) as Record<string, unknown[]>;
  };
  const copies = async () => (await readdir(tmpdir())).filter((n) => n.startsWith('secondbrain-copia-'));

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    client = await new mongo.MongoClient(server.getUri()).connect();
    real = client.db('dados');
    test = client.db('dados-teste');
    await real.collection('tasks').insertMany([{ name: 'Ligar para o dentista' }, { name: 'Correr' }]);
    await real.collection('tasks').createIndex({ name: 1 }, { unique: true });
    for (const name of ['auth_sessions', 'device_credentials', 'outside_keys', 'push_subscriptions']) {
      await real.collection(name).insertOne({ secret: name });
    }
  });
  afterAll(async () => {
    await client.close();
    await server.stop();
  });

  it('refaz o banco de teste com os dados e os índices, sem o que liga aos aparelhos', async () => {
    const before = await contents(real);
    const leftovers = await copies();
    await test.collection('tasks').insertOne({ name: 'De um teste antigo' });
    await test.collection('rascunhos').insertOne({ name: 'De um teste antigo' });

    const { name, collections } = await copyToTestDatabase(real);
    expect(name).toBe('dados-teste');
    expect(collections).toMatchObject([{ name: 'tasks', count: 2 }]);
    expect(await contents(test)).toEqual({ tasks: before.tasks });
    expect(await test.collection('tasks').indexes()).toContainEqual(
      expect.objectContaining({ key: { name: 1 }, unique: true }),
    );
    // o de uso só é lido, e nenhuma cópia fica no disco
    expect(await contents(real)).toEqual(before);
    expect(await copies()).toEqual(leftovers);
  });

  it('se a leitura falha ou a cópia não cabe no Atlas, o banco de teste fica como estava', async () => {
    await test.collection('tasks').insertOne({ name: 'De agora' });
    const before = await contents(test);
    const but = (changes: object) => Object.assign(Object.create(real) as mongo.Db, changes);
    const broken = { listIndexes: () => ({ toArray: () => Promise.reject(new Error('caiu')) }) };
    await expect(copyToTestDatabase(but({ collection: () => broken }))).rejects.toThrow('caiu');
    const big = { dataSize: 150 * 1024 ** 2, indexSize: 60 * 1024 ** 2 };
    await expect(copyToTestDatabase(but({ stats: () => big }))).rejects.toThrow('tem 210 MB');
    expect(await contents(test)).toEqual(before);
  });

  it('nunca apaga um banco de teste para copiar ele mesmo', async () => {
    const before = await contents(test);
    await expect(copyToTestDatabase(test)).rejects.toThrow('já é um banco de teste');
    expect(await contents(test)).toEqual(before);
  });
});
