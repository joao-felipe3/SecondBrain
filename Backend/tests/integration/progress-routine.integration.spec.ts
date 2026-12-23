/** Integração da Fase 15A, Fatia 5: blocos da rotina com atividade no horário e palavras novas em documentos. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import type { SuggestionView } from '@src/progress/services/suggestions.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;

describe('Rotina e documentos como fontes de progresso (Fase 15A, Fatia 5)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('progress-routine');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  let now: number;
  beforeEach(async () => {
    // `settings` fica: um ouvinte atrasado do teste anterior a recriaria com os padrões, ao lado da deste teste
    const wiped = Object.values(conn.collections).filter((c) => c.collectionName !== 'settings');
    await Promise.all(wiped.map((c) => c.deleteMany({})));
    now = Date.now();
    await enable(true);
  });

  const enable = (on: boolean, extra: Record<string, boolean> = {}) =>
    http
      .patch(`/settings/${USER}`)
      .send({ progressSources: { guardian: on, calendar: on, document: on, ...extra } })
      .expect(200);
  const at = (minutes: number) => new Date(now + minutes * MIN).toISOString();
  const makeTask = async (name: string, extra: Record<string, unknown> = {}): Promise<string> =>
    (
      await http
        .post('/tasks')
        .send({ name, pomodorosPlanned: 2, deadline: at(1440), ...extra })
        .expect(201)
    ).body._id as string;
  const link = (taskId: string, kind: string, value: string) =>
    http.post(`/progress/tasks/${taskId}/links`).send({ kind, value });
  /** Como se o vínculo fosse de dias atrás: o teste não depende da hora em que roda. */
  const linkedLongAgo = () =>
    conn
      .collection('progress_task_links')
      .updateMany({}, { $set: { createdAt: new Date(now - 3 * 1440 * MIN) } });
  const synced = async () =>
    (await http.get(`/monitoring/${USER}/guardian/sync`).expect(200)).body as Record<string, unknown>;
  const work = (taskId: string, from: number, to: number) =>
    http
      .post('/progress/guardian/sessions')
      .send({ taskId, startedAt: at(from), endedAt: at(to), activeSeconds: (to - from) * 60 })
      .expect(201);
  const write = async (taskId: string, from: number, to: number, newWords: number) =>
    (
      await http
        .post('/progress/guardian/writing')
        .send({ taskId, startedAt: at(from), endedAt: at(to), newWords })
        .expect(201)
    ).body.suggested as boolean;
  /** Um bloco de todos os dias, no fuso UTC do teste, que começou há `from` minutos. */
  const makeBlock = async (from: number, durationMinutes: number, isAnchor = false) => {
    const start = new Date(now + from * MIN);
    const { body } = await http
      .post(`/routine/${USER}`)
      .send({
        name: 'Estudo',
        kind: 'other',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startMinute: start.getUTCHours() * 60 + start.getUTCMinutes(),
        durationMinutes,
        isAnchor,
      })
      .expect(201);
    return { id: body.id as string, day: start.toISOString().slice(0, 10) };
  };
  const plans = async (taskId: string) =>
    (await http.get(`/progress/tasks/${taskId}/links`).expect(200)).body.plans as Array<{
      endsAt: string;
      done: boolean;
    }>;
  const pending = async () =>
    (
      await http
        .get(`/progress/suggestions?day=${new Date(now + 2 * 1440 * MIN).toISOString().slice(0, 10)}`)
        .expect(200)
    ).body as SuggestionView[];
  const answer = (id: string, action: string, body: object = {}) =>
    http.post(`/progress/suggestions/${id}/${action}`).send(body).expect(201);

  it('bloco com trabalho no horário vira sessão; sem trabalho, não pergunta', async () => {
    const [task, idle] = [await makeTask('Estudar'), await makeTask('Parada')];
    const block = await makeBlock(-180, 120);
    await link(task, 'event', block.id).expect(201);
    await link(idle, 'event', block.id).expect(201);
    await linkedLongAgo();
    expect(await pending()).toEqual([]);

    await work(task, -170, -140);
    const found = (await pending()).filter((s) => s.source === 'calendar');
    expect(found).toMatchObject([
      {
        task: { id: task },
        sources: ['calendar', 'guardian'],
        reason:
          'Bloco “Estudo”, com 30 min de atividade nele · 30 min de uso no que você vinculou à tarefa',
      },
    ]);
    expect(found[0].minutes).toBe(120);
    expect((await pending()).filter((s) => s.source === 'calendar')).toHaveLength(1);

    // o tempo do Guardião já está dentro do bloco: não sobra nada para contar outra vez
    await answer(found[0].id, 'accept', { with: found[0].ids.slice(1) });
    expect(await pending()).toEqual([]);
    expect(await plans(task)).toMatchObject(
      block.day === new Date(now).toISOString().slice(0, 10) ? [{ done: true }] : [{ done: false }],
    );
  });

  it('o que a pessoa descartou não prova o bloco, e a fonte desligada não olha', async () => {
    const task = await makeTask('Estudar');
    await link(task, 'event', (await makeBlock(-180, 120)).id).expect(201);
    await linkedLongAgo();
    await work(task, -170, -140);
    await enable(true, { calendar: false });
    const [seen] = await pending();
    expect(seen.source).toBe('guardian');
    await answer(seen.id, 'discard');
    await enable(true);
    expect(await pending()).toEqual([]);
  });

  it('o toque na âncora prova o bloco de uma tarefa só', async () => {
    const task = await makeTask('Treinar');
    const block = await makeBlock(-180, 60, true);
    await link(task, 'event', block.id).expect(201);
    await linkedLongAgo();
    await http
      .post(`/anchors/${USER}/complete`)
      .send({ blockId: block.id, day: block.day })
      .expect((res) => expect(res.status).toBeLessThan(300));
    expect(await pending()).toMatchObject([
      { source: 'calendar', minutes: 60, reason: 'Bloco “Estudo”, que você marcou como feito' },
    ]);
  });

  it('antes do dia do vínculo, o bloco não era desta tarefa', async () => {
    const task = await makeTask('Estudar');
    await link(task, 'event', (await makeBlock(-180, 120)).id).expect(201);
    await conn
      .collection('progress_task_links')
      .updateMany({}, { $set: { createdAt: new Date(now + 1440 * MIN) } });
    await work(task, -170, -140);
    expect((await pending()).map((s) => s.source)).toEqual(['guardian']);
  });

  it('o bloco que ainda não acabou é só planejado', async () => {
    const task = await makeTask('Estudar');
    await link(task, 'event', (await makeBlock(-30, 60)).id).expect(201);
    await work(task, -30, -5);
    expect((await pending()).map((s) => s.source)).toEqual(['guardian']);
    const [plan] = await plans(task);
    expect(plan.done).toBe(false);
    expect(new Date(plan.endsAt).getTime()).toBeGreaterThan(now);
  });

  it('manda ao Guardião só os arquivos do computador, com a fonte de documentos ligada', async () => {
    const task = await makeTask('Escrever');
    await link(task, 'document', 'C:\\Textos\\a.docx').expect(201);
    await link(task, 'document', 'https://docs.google.com/document/d/1').expect(201);
    expect(await synced()).toMatchObject({
      workLinks: [],
      documents: [{ path: 'C:\\Textos\\a.docx', taskId: task }],
    });
    await enable(true, { document: false });
    expect(await synced()).toMatchObject({ documents: [] });
    expect(await write(task, -60, -10, 500)).toBe(false);
  });

  it('palavras novas viram uma sessão que cresce', async () => {
    const task = await makeTask('Escrever');
    expect(await write(task, -60, -50, 5)).toBe(false);
    expect(await write(task, -60, -40, 200)).toBe(true);
    expect(await write(task, -60, -20, 450)).toBe(true);
    expect(await pending()).toMatchObject([
      {
        source: 'document',
        minutes: 40,
        reason: '450 palavras novas no documento vinculado. Começo estimado',
      },
    ]);
  });
});
