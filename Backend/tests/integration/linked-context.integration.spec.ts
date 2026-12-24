/** Integração da Fase 16, item 25: as tarefas e os projetos ligados na conversa do projeto (ADR-037). */
import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

describe('Ligações na conversa do projeto (Fase 16)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const answer = jest.spyOn(GeminiExecutorService.prototype, 'generateContent');

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('linked');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    const { AppModule } = await import('@src/app.module');
    const module = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    await Promise.all(Object.values(conn.models).map((model) => model.init()));
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    answer.mockRestore();
    await app?.close();
    await mongo?.stop();
  });

  const deadline = new Date(Date.now() + 86_400_000).toISOString();
  const addProject = async (name: string, extra: object = {}) => {
    const row = { name, status: 'in-progress', createdAt: new Date(), ...extra };
    return String((await conn.collection('projects').insertOne(row)).insertedId);
  };
  const addTask = async (name: string, project: string) => {
    const { body } = await http
      .post('/tasks')
      .send({ name, project, priority: 2, pomodorosPlanned: 1, deadline })
      .expect(201);
    return String(body._id);
  };
  const addLink = (taskId: string, kind: string, value: string, userId = 'default-user') =>
    conn.collection('progress_task_links').insertOne({ userId, taskId, kind, value, branch: '' });

  it('leva só o que tem ligação registrada e guarda em que a resposta se apoiou', async () => {
    const site = await addProject('Site', { githubRepo: 'https://github.com/Eu/Site' });
    const english = await addProject('Curso de idiomas');
    const book = await addProject('Livro');
    const design = await addProject('Marca');
    const loose = await addProject('Jardim');
    const other = await addProject('Projeto alheio', { userId: 'outra-pessoa' });

    const publish = await addTask('Publicar a página', site);
    const domain = await addTask('Comprar o domínio', site);
    const translate = await addTask('Revisar a tradução', english);
    const chapter = await addTask('Escrever o capítulo', book);
    const logo = await addTask('Desenhar a marca', design);
    const garden = await addTask('Regar as plantas', loose);
    const foreign = await addTask('Segredo', other);
    await conn.collection('tasks').updateOne({ name: 'Segredo' }, { $set: { userId: 'outra-pessoa' } });

    for (const dependsOnTaskId of [domain, translate, foreign]) {
      const link = {
        taskId: publish,
        dependsOnTaskId,
        projectId: site,
        relationship: 'finish-to-start',
      };
      await conn.collection('taskdependencies').insertOne(link);
    }
    // o mesmo repositório do projeto, a mesma pasta de uma tarefa, e um site, que não liga ninguém
    await addLink(chapter, 'repo', 'eu/site');
    await addLink(domain, 'folder', 'C:\\Trabalho');
    await addLink(logo, 'folder', 'C:\\Trabalho');
    await addLink(domain, 'site', 'youtube.com');
    await addLink(garden, 'site', 'youtube.com');
    await addLink(garden, 'folder', 'C:\\Trabalho', 'outra-pessoa');

    answer.mockResolvedValue(
      JSON.stringify({ answer: 'Compre o domínio antes.', basis: ['projeto'], linked: [1, 3, 99] }),
    );
    const { body } = await http
      .post(`/projects/${site}/chat`)
      .send({ question: 'Quando consigo publicar a página?' })
      .expect(201);

    const prompt = answer.mock.calls.at(-1)![0];
    expect(prompt).toContain(
      '- Depende de: "Comprar o domínio" (a fazer), "Revisar a tradução" (a fazer, do projeto "Curso de idiomas")',
    );
    expect(prompt).toContain('- Ligação: "Publicar a página" depende de "Revisar a tradução"');
    expect(prompt).toContain('- Ligação: usa o mesmo repositório');
    expect(prompt).toContain('- Ligação: usa a mesma pasta');
    expect(prompt).toContain('"Escrever o capítulo"');
    // nem o que é de outra pessoa, nem o que não se liga, nem o endereço da pasta
    expect(prompt).not.toMatch(/Segredo|alheio|Jardim|Trabalho/);

    const linked = [
      { kind: 'task', title: 'Publicar a página', why: 'depende de "Comprar o domínio"' },
      {
        kind: 'project',
        title: 'Curso de idiomas',
        why: '"Publicar a página" depende de "Revisar a tradução"',
      },
    ];
    expect(body.message).toMatchObject({ basis: ['projeto', 'ligacoes'], linked });
    const { body: history } = await http.get(`/projects/${site}/chat`).expect(200);
    expect(history.messages.at(-1).linked).toEqual(linked);
  });

  it('o projeto que divide o plano das semanas entra como ligado', async () => {
    const [main, support] = [await addProject('Tese'), await addProject('Violão')];
    const today = new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10);
    await conn.collection('cycle_plans').insertOne({
      userId: 'default-user',
      from: today,
      weeks: 4,
      mainId: main,
      mainGoal: 300,
      supportId: support,
      supportGoal: 60,
    });
    answer.mockResolvedValue(JSON.stringify({ answer: 'Comece pela tese.', basis: ['geral'] }));
    await http.post(`/projects/${main}/chat`).send({ question: 'Por onde começo?' }).expect(201);
    const prompt = answer.mock.calls.at(-1)![0];
    expect(prompt).toContain('Projeto "Violão"');
    expect(prompt).toContain('é o projeto de apoio do plano das semanas');
  });
});
