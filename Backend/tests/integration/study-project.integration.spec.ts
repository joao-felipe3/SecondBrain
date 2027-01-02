/**
 * O projeto de estudo (Fase 18, itens 26 a 30): trilha e projeto com o mesmo progresso e o mesmo tempo. Sobe o `AppModule`
 * inteiro contra um MongoDB em memória e usa só a API.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';
const DAY = 86_400_000;
const settle = () => new Promise((r) => setTimeout(r, 500));
const inDays = (days: number) => new Date(Date.now() + days * DAY).toISOString();

describe('Projeto de estudo', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let projectId: string;
  let chapters: string[];

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('study-project');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await settle();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    const { body } = await http
      .post('/projects')
      .send({
        name: 'Cristianismo Puro e Simples',
        description: 'Ler o livro do começo, com anotações',
        color: '#884422',
        startDate: inDays(-1),
        deadline: inDays(60),
        plannedHours: 10,
        shortTermGoal: 'curto',
        midTermGoal: 'médio',
        longTermGoal: 'longo',
        status: 'active',
        experience: 0,
        reward: 0,
      })
      .expect(201);
    projectId = body._id;
    chapters = [];
    for (const [index, name] of ['Capítulo 1', 'Capítulo 2', 'Capítulo 3'].entries()) {
      chapters.push(await addTask({ name, deadline: inDays(5 + index) }));
    }
    await settle();
  });

  async function addTask(fields: Record<string, unknown>): Promise<string> {
    const { body } = await http
      .post('/tasks')
      .send({ pomodorosPlanned: 4, priority: 3, difficult: 2, project: projectId, ...fields })
      .expect(201);
    return body._id;
  }
  const view = async () => (await http.get(`/academy/projects/${projectId}`).expect(200)).body;
  const start = async (body: Record<string, unknown> = {}) =>
    (await http.post(`/academy/projects/${projectId}/track`).send(body).expect(201)).body;
  const trackNow = async (id: string) => (await http.get(`/academy/tracks/${id}`).expect(200)).body;
  const onTrack = async (id: string) =>
    (await http.get(`/academy/tracks/${id}/project`).expect(200)).body;
  const taskNow = async (id: string) => (await http.get(`/tasks/${id}`).expect(200)).body;
  /** A estimativa que a previsão do projeto usa. */
  const planned = async (id: string) => Math.round((await taskNow(id)).pertExpectedMinutes);
  const project = async () => (await http.get(`/projects/${projectId}`).expect(200)).body;
  const setStatus = (trackId: string, moduleId: string, status: string) =>
    http.patch(`/academy/tracks/${trackId}/modules/${moduleId}`).send({ status });
  async function study(trackId: string, moduleId: string, minutes: number, endedAt = new Date()) {
    await http
      .post(`/academy/tracks/${trackId}/modules/${moduleId}/sessions`)
      .send({
        durationMinutes: minutes,
        timedSeconds: minutes * 60,
        startedAt: new Date(endedAt.getTime() - minutes * 60_000).toISOString(),
        endedAt: endedAt.toISOString(),
      })
      .expect(201);
    await settle();
  }

  it('pergunta, mostra antes e cria a trilha com um módulo por capítulo', async () => {
    const asked = await view();
    expect(asked).toMatchObject({ state: 'suggested', track: null, sync: { count: 3 } });
    expect(await conn.collection('study_tracks').countDocuments()).toBe(0);

    const linked = await start({
      currentBackground: 'Já li até a metade',
      weeklyHours: 7,
      privacy: { shareBackground: false },
    });
    expect(linked).toMatchObject({
      state: 'linked',
      track: { connected: true, totalModules: 3, completedModules: 0, next: { title: 'Capítulo 1' } },
      sync: { count: 0 },
    });
    expect((await project()).workType).toBe('study');
    const track = await trackNow(linked.track.id);
    expect(track).toMatchObject({
      title: 'Cristianismo Puro e Simples',
      projectId,
      currentBackground: 'Já li até a metade',
      weeklyHours: 7,
      privacy: { shareBackground: false },
    });
    const minutes = await planned(chapters[0]);
    expect(track.modules.map((m: any) => [m.title, m.estimatedMinutes, m.link.taskId])).toEqual(
      chapters.map((id, i) => [`Capítulo ${i + 1}`, minutes, id]),
    );
  });

  it('dizer que não é de estudo para de perguntar, e outro tipo de projeto não muda', async () => {
    await http.post(`/academy/projects/${projectId}/decline`).expect(201);
    expect(await view()).toMatchObject({ state: 'none', declined: true });
    await http.patch(`/projects/${projectId}`).send({ workType: 'execution' }).expect(200);
    expect((await view()).state).toBe('none');
  });

  it('concluir e reabrir vale dos dois lados, e a recompensa vem uma vez', async () => {
    const { track } = await start();
    const [first, second] = (await trackNow(track.id)).modules;
    const paid = () =>
      conn.collection('game_ledger').countDocuments({ userId: USER, kind: 'task-completed' });

    await setStatus(track.id, first.id, 'completed').expect(200);
    await settle();
    expect(await taskNow(chapters[0])).toMatchObject({ isConcluded: true, status: 'done' });
    const rewards = await conn.collection('game_ledger').countDocuments({ userId: USER });
    expect(rewards).toBeGreaterThan(0);

    await setStatus(track.id, first.id, 'in_progress').expect(200);
    await settle();
    expect(await taskNow(chapters[0])).toMatchObject({ isConcluded: false, status: 'doing' });
    await setStatus(track.id, first.id, 'completed').expect(200);
    await settle();
    expect(await conn.collection('game_ledger').countDocuments({ userId: USER })).toBe(rewards);
    expect(await paid()).toBeLessThanOrEqual(1);

    await http.patch(`/tasks/${chapters[1]}/conclude`).send({}).expect(200);
    await settle();
    const after = await trackNow(track.id);
    expect(after.modules.find((m: any) => m.id === second.id).status).toBe('completed');
    expect((await view()).sync.count).toBe(0);
  });

  it('com passo aberto na tarefa, o módulo não conclui e diz qual é a tarefa', async () => {
    const blocked = await addTask({
      name: 'Capítulo 4',
      checklist: [{ item: 'Escrever o resumo', completed: false, order: 0 }],
    });
    const { track } = await start();
    const mod = (await trackNow(track.id)).modules.find((m: any) => m.link.taskId === blocked);
    const { body } = await setStatus(track.id, mod.id, 'completed').expect(409);
    expect(body.message).toContain('“Capítulo 4” ainda tem um passo aberto');
    const after = (await trackNow(track.id)).modules.find((m: any) => m.id === mod.id);
    expect(after.status).toBe('pending');
  });

  it('o estudo entra nas horas do projeto uma vez só, junto com o pomodoro', async () => {
    const { track } = await start({ weeklyHours: 7 });
    const [first] = (await trackNow(track.id)).modules;
    const endedAt = new Date(Date.now() - 60_000);
    // os últimos 25 dos 50 minutos já foram contados pelo pomodoro da tarefa
    await http
      .post(`/pomodoro/sessions/${USER}`)
      .send({
        kind: 'focus',
        taskId: chapters[0],
        plannedSeconds: 1500,
        actualSeconds: 1500,
        completed: true,
        startedAt: new Date(endedAt.getTime() - 1_500_000).toISOString(),
        endedAt: endedAt.toISOString(),
      })
      .expect(201);
    await settle();
    await study(track.id, first.id, 50, endedAt);

    expect((await taskNow(chapters[0])).pomodorosDid).toBe(1);
    const side = await onTrack(track.id);
    expect(side.minutes[first.id]).toBe(50);
    expect(side.forecast.weeklyPlanned).toBe(7);
    expect(side.forecast.status).not.toBe('no_plan');
    // três capítulos de 104 min, arredondados para meia hora
    expect(side.forecast.totalHours).toBe(5);
    // e não vira sugestão para confirmar de novo
    expect(await conn.collection('progress_suggestions').countDocuments()).toBe(0);
    const hours = await conn.collection('projectprogresses').find({}).toArray();
    expect(hours.reduce((sum, row) => sum + row.completedHours, 0)).toBeCloseTo(0.5, 1);
  });

  it('o que foi registrado à mão no projeto aparece na trilha', async () => {
    const { track } = await start();
    await http.post(`/projects/${projectId}/sessions`).send({ hours: 1.5 }).expect(201);
    expect((await onTrack(track.id)).looseMinutes).toBe(90);
  });

  it('a página do projeto mostra cartões, quizzes e anotações, e a tarefa sabe qual módulo abrir', async () => {
    const { track } = await start();
    expect(track).toMatchObject({
      dueCards: 0,
      quizzes: { total: 0, open: 0, lastScore: null },
      notes: [],
    });
    const [first] = (await trackNow(track.id)).modules;
    await http
      .post(`/academy/tracks/${track.id}/flashcards`)
      .send({ moduleId: first.id, front: 'O que é a lei moral?', back: 'A que todos reconhecem.' })
      .expect(201);
    await http
      .patch(`/academy/tracks/${track.id}/modules/${first.id}/notes`)
      .send({ notes: `## Primeira **linha**\n- [ ] [longa](https://x.y) ${'longa '.repeat(40)}` })
      .expect(200);
    await http.post(`/academy/tracks/${track.id}/quizzes`).send({ moduleId: first.id }).expect(201);

    const seen = (await view()).track;
    expect(seen).toMatchObject({ dueCards: 1, quizzes: { total: 1, open: 1, lastScore: null } });
    expect(seen.notes).toEqual([
      {
        moduleId: first.id,
        title: 'Capítulo 1',
        excerpt: expect.stringMatching(/^Primeira linha longa.*…$/),
      },
    ]);
    expect(seen.notes[0].excerpt.length).toBeLessThanOrEqual(90);

    const links = (await http.get('/academy/task-links').expect(200)).body;
    expect(links).toHaveLength(3);
    expect(links).toContainEqual({
      trackId: track.id,
      moduleId: first.id,
      taskId: chapters[0],
      packageId: null,
    });
    await http.delete(`/academy/projects/${projectId}/track`).expect(200);
    expect((await http.get('/academy/task-links').expect(200)).body).toEqual([]);
  });

  it('mudou o plano: mostra antes, aplica só o que foi visto e não apaga estudo', async () => {
    const { track } = await start();
    const [first, second] = (await trackNow(track.id)).modules;
    await http
      .patch(`/academy/tracks/${track.id}/modules/${first.id}/notes`)
      .send({ notes: 'A lei da natureza humana' })
      .expect(200);

    await http.delete(`/tasks/item/${chapters[0]}`).expect(200);
    await http.delete(`/tasks/item/${chapters[1]}`).expect(200);
    await http.patch(`/tasks/${chapters[2]}`).send({ name: 'Capítulo 3, com calma' }).expect(200);
    const seen = await view();
    expect(seen.sync).toMatchObject({
      add: [],
      drop: [
        { moduleId: first.id, keeps: true },
        { moduleId: second.id, keeps: false },
      ],
      change: [{ title: 'Capítulo 3', newTitle: 'Capítulo 3, com calma' }],
    });
    expect((await onTrack(track.id)).pending).toBe(3);
    // nada mudou até a pessoa aplicar
    expect((await trackNow(track.id)).modules).toHaveLength(3);

    const extra = await addTask({ name: 'Capítulo 4', deadline: inDays(20) });
    const sync = (fingerprint: string) =>
      http.post(`/academy/projects/${projectId}/sync`).send({ fingerprint });
    await sync(seen.sync.fingerprint).expect(409);
    const { body } = await sync((await view()).sync.fingerprint).expect(201);
    expect(body.sync.count).toBe(0);
    const { modules } = await trackNow(track.id);
    expect(modules.map((m: any) => [m.title, m.link?.taskId ?? null])).toEqual([
      ['Capítulo 1', null],
      ['Capítulo 3, com calma', chapters[2]],
      ['Capítulo 4', extra],
    ]);
    expect(modules[0].quickNotes).toBe('A lei da natureza humana');
  });

  it('o módulo que a pessoa tirou não volta sozinho', async () => {
    const { track } = await start();
    const [first] = (await trackNow(track.id)).modules;
    await http.delete(`/academy/tracks/${track.id}/modules/${first.id}`).expect(200);
    expect((await view()).sync).toMatchObject({ count: 0, skipped: 1 });
    const { body } = await http.post(`/academy/projects/${projectId}/bring-back`).expect(201);
    expect(body.sync.add).toEqual([expect.objectContaining({ taskId: chapters[0] })]);
  });

  it('soltar ou apagar o projeto deixa a trilha inteira na Academia', async () => {
    const { track } = await start();
    const { body } = await http.delete(`/academy/projects/${projectId}/track`).expect(200);
    expect(body).toMatchObject({ state: 'study', declined: true, track: null });
    expect(await trackNow(track.id)).toMatchObject({ projectId: null, summary: { totalModules: 3 } });
    // solta, ela não mexe mais nas tarefas
    const [first] = (await trackNow(track.id)).modules;
    await setStatus(track.id, first.id, 'completed').expect(200);
    await settle();
    expect((await taskNow(chapters[0])).isConcluded).toBe(false);

    const again = await start();
    expect(again.track.id).not.toBe(track.id);
    await http.delete(`/projects/${projectId}`).expect(200);
    await settle();
    const left = await trackNow(again.track.id);
    expect(left.projectId).toBeNull();
    expect(left.modules).toHaveLength(3);
    expect(left.modules.every((m: any) => !m.link)).toBe(true);
  });

  it('com WBS, o módulo é o pacote e conclui quando a última tarefa conclui', async () => {
    const pack = new Types.ObjectId();
    await conn.collection('wbsnodes').insertOne({
      _id: pack,
      projectId,
      name: 'Livro I',
      level: 1,
      order: 0,
      estimatedHours: 4,
    });
    await conn
      .collection('tasks')
      .updateMany(
        { _id: { $in: chapters.slice(0, 2).map((id) => new Types.ObjectId(id)) } },
        { $set: { parentWbsNodeId: String(pack) } },
      );
    const { track } = await start();
    const { modules } = await trackNow(track.id);
    expect(modules.map((m: any) => [m.title, m.estimatedMinutes])).toEqual([
      ['Livro I', 240],
      ['Capítulo 3', await planned(chapters[2])],
    ]);
    const status = async () => (await trackNow(track.id)).modules[0].status;
    await http.patch(`/tasks/${chapters[0]}/conclude`).send({}).expect(200);
    await settle();
    expect(await status()).toBe('pending');
    await http.patch(`/tasks/${chapters[1]}/conclude`).send({}).expect(200);
    await settle();
    expect(await status()).toBe('completed');
    await setStatus(track.id, modules[0].id, 'in_progress').expect(200);
    await settle();
    const open = await Promise.all(chapters.slice(0, 2).map(taskNow));
    expect(open.filter((t) => !t.isConcluded)).toHaveLength(1);
    expect(await status()).toBe('in_progress');
  });
});
