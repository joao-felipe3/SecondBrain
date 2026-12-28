/** Integração da Fase 16 e 17B (item 19): memória de tarefas concluídas, Descarga e notas não particulares (ADR-035 e ADR-039). */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import type { MemoryStatus } from '@src/memory/memory.service';
import { JobQueue } from '@src/shared/jobs/job-queue.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

describe('Memória na conversa do projeto (Fase 16)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const embed = jest.spyOn(GeminiExecutorService.prototype, 'embedText');
  const answer = jest.spyOn(GeminiExecutorService.prototype, 'generateContent');

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('memory');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(conn.models).map((model) => model.init()));
    http = request(app.getHttpServer());
    // só a direção importa: o assunto "site" fica num lado e o resto no outro
    embed.mockImplementation((text) =>
      Promise.resolve(
        Array.from({ length: 768 }, (_, i) => (i === (/deploy|site/i.test(text) ? 0 : 1) ? 1 : 0)),
      ),
    );
  });

  afterAll(async () => {
    embed.mockRestore();
    answer.mockRestore();
    await app?.close();
    await mongo?.stop();
  });

  const tomorrow = new Date(Date.now() + 86_400_000).toISOString();
  const status = async () => (await http.get('/memory').expect(200)).body as MemoryStatus;
  /** Os ouvintes rodam depois da resposta. */
  const until = async (ready: () => Promise<boolean>) => {
    for (let i = 0; i < 100 && !(await ready()); i += 1) await new Promise((r) => setTimeout(r, 50));
    expect(await ready()).toBe(true);
  };
  const complete = async (name: string, description: string) => {
    const { body } = await http
      .post('/tasks')
      .send({ name, description, priority: 2, pomodorosPlanned: 1, deadline: tomorrow })
      .expect(201);
    await http.patch(`/tasks/${body._id}/status`).send({ status: 'done' }).expect(200);
    return body._id as string;
  };

  it('do ligar ao apagar, pelas rotas do app', async () => {
    await complete('Renovar o certificado', 'O site não abria no deploy');
    expect(await status()).toMatchObject({ enabled: false, tasks: 0, estimate: { texts: 1 } });
    await http.put('/memory').send({ enabled: 'sim' }).expect(400);

    await http.put('/memory').send({ enabled: true }).expect(200);
    const queue = app.get(JobQueue);
    const drain = () => queue.runDue(() => new Date(Date.now() + 120_000));
    await drain();
    expect(await status()).toMatchObject({ enabled: true, tasks: 1, waiting: 0 });

    // com ela ligada, o que é concluído ou anotado entra sozinho; nota particular nunca entra
    const bread = await complete('Comprar pão', '');
    const { body: dump } = await http
      .post('/cognitive/default-user/brain-dump')
      .send({ text: 'Ligar para o banco' });
    const notePayload = {
      title: 'Checklist de deploy',
      body: 'Conferir DNS antes de publicar o site',
      isPrivate: false,
      base: 0,
      editor: 'pc',
      at: '2026-12-20T12:00:00.000Z',
    };
    await http.put('/notes/nota-publica-1').send(notePayload).expect(200);
    await http
      .put('/notes/nota-particular-1')
      .send({ ...notePayload, title: 'Segredo', body: 'Senha secreta do site', isPrivate: true })
      .expect(200);
    await until(async () => {
      const s = await status();
      return s.tasks === 2 && s.dumps === 1 && s.notes === 1;
    });
    await drain();

    const { insertedId } = await conn
      .collection('projects')
      .insertOne({ name: 'Site', status: 'in-progress', createdAt: new Date() });
    answer.mockResolvedValue(
      JSON.stringify({ answer: 'Você renovou o certificado.', basis: ['geral'], remembered: [1] }),
    );
    const { body: reply } = await http
      .post(`/projects/${String(insertedId)}/chat`)
      .send({ question: 'Como resolvi o erro no deploy?' })
      .expect(201);
    const lastPrompt = answer.mock.calls.at(-1)![0];
    expect(lastPrompt).toContain('O site não abria no deploy');
    expect(lastPrompt).toContain('Conferir DNS antes de publicar o site');
    expect(lastPrompt).not.toContain('Senha secreta do site');
    expect(reply.message).toMatchObject({
      basis: ['geral', 'memoria'],
      memories: [{ kind: 'task', title: 'Renovar o certificado' }],
    });

    // marcar a nota como particular tira da memória na hora
    await http
      .put('/notes/nota-publica-1')
      .send({ ...notePayload, isPrivate: true, base: 1 })
      .expect(200);
    await until(async () => (await status()).notes === 0);

    // apagar a tarefa ou a anotação tira da memória
    await http.delete(`/tasks/item/${bread}`).expect(200);
    await http.delete(`/cognitive/default-user/brain-dump/${dump._id}`).expect(200);
    await until(async () => (await status()).tasks + (await status()).dumps === 1);

    const { body: erased } = await http.delete('/memory').expect(200);
    expect(erased).toMatchObject({ enabled: false, tasks: 0, dumps: 0, notes: 0 });
    await drain();
    expect(await conn.collection('memory_items').countDocuments()).toBe(0);
    // apagar a memória não apaga as notas do usuário
    expect((await http.get('/notes').expect(200)).body).toHaveLength(2);
  });
});
