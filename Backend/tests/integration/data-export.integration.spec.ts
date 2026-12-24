/** Fase 17B, item 7: "Exportar tudo". Sobe o `AppModule` contra um MongoDB em memória. */
import type { INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { EXPORTED, NOT_EXPORTED, TASKS } from '@src/data-export/data-export.catalog';

jest.setTimeout(120_000);

const USER = 'default-user';
const SECRET = 'segredo-que-nao-pode-sair';

describe('Exportar tudo', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('data-export');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  const models = () => Object.values(conn.models);
  const exported = () => new Set([TASKS, ...Object.values(EXPORTED)]);

  it('toda coleção do app está em uma das duas listas, e só em uma', () => {
    const all = [...new Set(models().map((model) => model.collection.name))].sort();
    const listed = [TASKS, ...Object.values(EXPORTED), ...Object.keys(NOT_EXPORTED)].sort();
    expect(listed).toEqual(all);
  });

  it('nenhum campo exportado tem nome de credencial', () => {
    const suspicious = /token|hash|secret|password|senha|credential|api_?key|endpoint|cookie/i;
    const found = models()
      .filter((model) => exported().has(model.collection.name))
      .flatMap((model) =>
        Object.keys(model.schema.paths)
          .filter((path) => suspicious.test(path))
          .map((path) => `${model.collection.name}.${path}`),
      );
    expect(found).toEqual([]);
  });

  it('baixa um JSON com tarefas, hábitos, projetos e notas, só os da pessoa e sem segredo', async () => {
    const insert = (name: string, ...rows: object[]) => conn.collection(name).insertMany(rows);
    await insert(
      'tasks',
      { userId: USER, name: 'Pagar "a luz"\ncom juros', __v: 0 },
      { name: 'Antiga, sem dono gravado' },
      { userId: 'outra', name: 'De outra pessoa' },
      { userId: USER, name: 'Beber água', recurringRule: { frequency: 'daily', interval: 1 } },
    );
    await insert('projects', { userId: USER, name: 'TCC' });
    await insert('brain_dump_items', { userId: USER, text: 'ideia solta' });
    await insert('commitments', { userId: USER, name: 'Dentista', date: '2027-01-14' });
    for (const name of Object.keys(NOT_EXPORTED)) {
      await insert(name, { userId: USER, passwordHash: SECRET, tokenHash: SECRET, text: SECRET });
    }

    const res = await request(app.getHttpServer())
      .get('/data-export')
      .buffer(true)
      .parse((stream, done) => {
        const parts: Buffer[] = [];
        stream.on('data', (part: Buffer) => parts.push(part));
        stream.on('end', () => done(null, Buffer.concat(parts).toString('utf8')));
      })
      .expect(200)
      .expect('Content-Type', /application\/json/)
      .expect('Content-Disposition', /attachment/);
    const text = res.body as string;
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain('De outra pessoa');

    const { app: name, formato, dados } = JSON.parse(text);
    expect({ name, formato }).toEqual({ name: 'Second Brain', formato: 1 });
    expect(Object.keys(dados)).toEqual(['tarefas', 'habitos', ...Object.keys(EXPORTED)]);
    const names = (list: Array<{ name: string }>) => list.map((row) => row.name);
    expect(names(dados.tarefas)).toEqual(['Pagar "a luz"\ncom juros', 'Antiga, sem dono gravado']);
    expect(names(dados.habitos)).toEqual(['Beber água']);
    expect(dados.projetos).toEqual([{ id: expect.any(String), name: 'TCC' }]);
    expect(dados.descarga[0].text).toBe('ideia solta');
    expect(names(dados.compromissos)).toEqual(['Dentista']);
  });
});
