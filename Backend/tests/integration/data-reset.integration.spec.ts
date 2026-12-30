/** "Recomeçar do zero". Sobe o `AppModule` contra um MongoDB em memória. */
import { type INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { DailyBackupService } from '@src/backup/daily-backup.service';
import { KEPT, RESET_GROUPS, RESET_GROUP_NAMES } from '@src/data-reset/data-reset.catalog';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Recomeçar do zero', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('data-reset');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const post = (body: object) => request(app.getHttpServer()).post('/data-reset').send(body);
  const count = (name: string, filter: object = {}) => conn.collection(name).countDocuments(filter);

  it('toda coleção do app está num grupo ou na lista do que fica', () => {
    const all = [...new Set(Object.values(conn.models).map((model) => model.collection.name))];
    const reset = new Set<string>(Object.values(RESET_GROUPS).flat());
    expect([...reset, ...KEPT].sort()).toEqual(all.sort());
    expect(KEPT.filter((name) => reset.has(name))).toEqual([]);
  });

  it('só aceita grupos conhecidos e a confirmação escrita', async () => {
    await conn.collection('notes').insertOne({ userId: USER, text: 'fica' });
    await post({ groups: ['notas'] }).expect(400);
    await post({ groups: ['tudo'], confirm: 'APAGAR' }).expect(400);
    await post({ groups: [], confirm: 'APAGAR' }).expect(400);
    expect(await count('notes')).toBe(1);
  });

  it('com backup configurado e falhando, não apaga nada', async () => {
    const backups = app.get(DailyBackupService);
    const status = jest.spyOn(backups, 'status').mockResolvedValue({ enabled: true } as never);
    const make = jest.spyOn(backups, 'backupNow').mockResolvedValue(false);
    await post({ groups: ['notas'], confirm: 'APAGAR' }).expect(503);
    expect(make).toHaveBeenCalled();
    expect(await count('notes')).toBe(1);
    status.mockRestore();
    make.mockRestore();
  });

  it('apaga o grupo pedido, da pessoa e sem dono, e deixa o resto', async () => {
    await conn
      .collection('tasks')
      .insertMany([
        { userId: USER, name: 'teste' },
        { name: 'sem dono' },
        { userId: 'outra', name: 'de outra pessoa' },
      ]);
    await conn.collection('settings').insertOne({ userId: USER });
    await post({ groups: ['missoes'], confirm: 'APAGAR' }).expect(200);
    expect(await count('tasks', { userId: 'outra' })).toBe(1);
    expect(await count('tasks')).toBe(1);
    expect(await count('notes')).toBe(1);
    expect(await count('settings')).toBeGreaterThan(0);
  });

  it('depois de apagar tudo, o app segue respondendo como novo', async () => {
    await post({ groups: RESET_GROUP_NAMES, confirm: 'APAGAR' }).expect(200);
    expect(await count('notes')).toBe(0);
    for (const path of ['/tasks', `/players/${USER}`, `/gamification/character/${USER}`]) {
      const res = await request(app.getHttpServer()).get(path);
      expect({ path, ok: res.status < 500 }).toEqual({ path, ok: true });
    }
  });
});
