/**
 * Testes de carga da Fase 7 (Onda E, item 13). Rodam com `npm run test:load`, fora da suíte comum (levam ~1 min).
 *
 * Sobem o `AppModule` inteiro contra um MongoDB em memória, como os testes de caracterização, e falam por HTTP:
 *
 * 1. Rajada de 500 conclusões: todas chegam ao razão do jogo (nenhum evento perdido), sem falha de ouvinte, e o
 *    projeto termina em 100%.
 * 2. Concorrência: duas conclusões no mesmo projeto ao mesmo tempo, repetidas em 20 projetos. Nenhuma se perde nas
 *    estatísticas do projeto nem no razão.
 * 3. SSE com 100 clientes: todos recebem o aviso de uma gravação; numa rajada de gravações os avisos são juntados; ao
 *    fechar, o servidor não fica com assinante pendurado.
 *
 * Os números (tempo total, p50, p95, vazão) saem no console e em `tests/load/results.json` (fora do git). Medem o
 * código, não a rede: com o Atlas a latência por consulta é bem maior (ver `Project/PHASE7_BASELINE.md`).
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as nodeHttp from 'node:http';
import type { AddressInfo } from 'node:net';
// eslint-disable-next-line @typescript-eslint/no-require-imports -- sem esModuleInterop no Jest do Backend
import request = require('supertest');
import { LiveUpdatesService } from '@src/shared/live/live-updates.service';

jest.setTimeout(300_000);

/**
 * Por padrão o teste usa um Mongo em memória. Para medir com a rede de verdade (D-02), aponte
 * `LOAD_TEST_MONGODB_URI` para um banco SÓ de teste no Atlas. Travas: o nome do banco na URI precisa conter "test" ou
 * "load" (para não escrever no banco de uso por engano), e no fim o banco inteiro é apagado. O `.env` nunca é lido aqui.
 */
const EXTERNAL_URI = process.env.LOAD_TEST_MONGODB_URI?.trim() || '';
const EXTERNAL_DB = EXTERNAL_URI
  ? decodeURIComponent(new URL(EXTERNAL_URI).pathname.replace(/^\//, ''))
  : '';

const BURST = 500;
const BURST_PARALLEL = 50;
const PAIRS = 20;
const SSE_CLIENTS = 100;

const results: Record<string, unknown> = {};

function dayOffset(days: number): string {
  const d = new Date();
  d.setUTCHours(15, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

async function eventually<T>(
  read: () => Promise<T>,
  ok: (value: T) => boolean,
  ms = 30_000,
): Promise<T> {
  const started = Date.now();
  let last = await read();
  while (!ok(last) && Date.now() - started < ms) {
    await new Promise((r) => setTimeout(r, 100));
    last = await read();
  }
  return last;
}

function percentile(sorted: number[], p: number): number {
  if (!sorted.length) return 0;
  const i = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[Math.max(0, i)]);
}

interface SseMessage {
  type: string;
  view?: string;
}

/** Um cliente SSE mínimo: junta as mensagens e marca quando chegou cada uma. */
function openStream(port: number) {
  const messages: Array<SseMessage & { at: number }> = [];
  let buffer = '';
  let req: nodeHttp.ClientRequest | null = null;
  const ready = new Promise<void>((resolve, reject) => {
    req = nodeHttp.get(
      { port, path: '/events/stream', headers: { accept: 'text/event-stream' } },
      (res) => {
        res.setEncoding('utf8');
        res.on('data', (chunk: string) => {
          buffer += chunk;
          let cut = buffer.indexOf('\n\n');
          while (cut >= 0) {
            const block = buffer.slice(0, cut);
            buffer = buffer.slice(cut + 2);
            const data = block
              .split('\n')
              .filter((line) => line.startsWith('data:'))
              .map((line) => line.slice(5).trim())
              .join('');
            if (data) messages.push({ ...(JSON.parse(data) as SseMessage), at: Date.now() });
            if (messages.length === 1) resolve();
            cut = buffer.indexOf('\n\n');
          }
        });
      },
    );
    req.on('error', reject);
  });
  return { messages, ready, close: () => req?.destroy() };
}

describe('Carga da Fase 7 (Onda E, item 13)', () => {
  let mongo: MongoMemoryServer | undefined;
  let app: INestApplication;
  let conn: Connection;
  let port: number;
  const api = () => request(app.getHttpServer());

  beforeAll(async () => {
    if (EXTERNAL_URI) {
      if (!/test|load/i.test(EXTERNAL_DB)) {
        throw new Error(
          'LOAD_TEST_MONGODB_URI precisa apontar para um banco cujo nome tenha "test" ou "load".',
        );
      }
      process.env.MONGODB_URI = EXTERNAL_URI;
    } else {
      mongo = await MongoMemoryServer.create();
      // o ambiente do processo vence o .env no ConfigModule: nunca o banco de verdade
      process.env.MONGODB_URI = mongo.getUri('load');
    }
    // sempre uma chave falsa: o teste de carga nunca gasta crédito do Gemini (e NODE_ENV=test bloqueia o cliente)
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.listen(0);
    port = (app.getHttpServer().address() as AddressInfo).port;
    conn = app.get<Connection>(getConnectionToken());
    // trava de segurança: sem URI externa, parar antes de escrever se não for o Mongo em memória
    if (EXTERNAL_URI) expect(conn.name).toBe(EXTERNAL_DB);
    else expect(['127.0.0.1', 'localhost']).toContain(conn.host);
  });

  afterAll(async () => {
    const out = path.join(__dirname, 'results.json');
    fs.writeFileSync(out, JSON.stringify({ measuredAt: new Date().toISOString(), ...results }, null, 2));
    console.log('Resultados da carga:\n' + JSON.stringify(results, null, 2));
    if (EXTERNAL_URI && conn?.name === EXTERNAL_DB) await conn.dropDatabase();
    await app?.close();
    await mongo?.stop();
  });

  async function createProject(name: string): Promise<string> {
    const res = await api()
      .post('/projects')
      .send({
        name,
        description: 'carga',
        color: '#225588',
        startDate: dayOffset(-1),
        deadline: dayOffset(60),
        plannedHours: 10,
        shortTermGoal: 'curto',
        midTermGoal: 'médio',
        longTermGoal: 'longo',
        status: 'active',
        experience: 0,
        reward: 0,
      })
      .expect(201);
    return res.body._id as string;
  }

  async function createTasks(projectId: string, count: number): Promise<string[]> {
    const ids: string[] = [];
    for (let i = 0; i < count; i += 25) {
      const batch = await Promise.all(
        Array.from({ length: Math.min(25, count - i) }, (_, j) =>
          api()
            .post('/tasks')
            .send({
              name: `Tarefa ${i + j}`,
              project: projectId,
              pomodorosPlanned: 1,
              priority: 2,
              difficult: 2,
              deadline: dayOffset(5),
            })
            .expect(201),
        ),
      );
      ids.push(...batch.map((res) => String(res.body._id)));
    }
    return ids;
  }

  const completedEntries = () =>
    conn.collection('game_ledger').countDocuments({ 'source.event': 'task.completed' });
  const failures = () => conn.collection('event_failures').countDocuments({});

  it(`rajada de ${BURST} conclusões: nenhum evento se perde e o projeto fecha em 100%`, async () => {
    const projectId = await createProject('Rajada');
    const ids = await createTasks(projectId, BURST);
    const ledgerBefore = await completedEntries();

    const latencies: number[] = [];
    const started = Date.now();
    for (let i = 0; i < ids.length; i += BURST_PARALLEL) {
      await Promise.all(
        ids.slice(i, i + BURST_PARALLEL).map(async (id) => {
          const t0 = Date.now();
          await api().patch(`/tasks/${id}/conclude`).expect(200);
          latencies.push(Date.now() - t0);
        }),
      );
    }
    const httpMs = Date.now() - started;

    const ledgerCount = await eventually(completedEntries, (n) => n - ledgerBefore >= BURST);
    const settledMs = Date.now() - started;
    const project = await eventually(
      async () => (await api().get(`/projects/${projectId}`).expect(200)).body,
      (p: { progressPercentage?: number }) => p.progressPercentage === 100,
    );

    latencies.sort((a, b) => a - b);
    results.target = EXTERNAL_URI ? `atlas:${EXTERNAL_DB}` : 'memória';
    results.burst = {
      completions: BURST,
      parallel: BURST_PARALLEL,
      httpMs,
      allEventsHandledMs: settledMs,
      reqPerSec: Math.round((BURST / httpMs) * 1000),
      p50Ms: percentile(latencies, 50),
      p95Ms: percentile(latencies, 95),
      maxMs: latencies[latencies.length - 1],
    };

    expect(ledgerCount - ledgerBefore).toBe(BURST);
    expect(await failures()).toBe(0);
    expect(project.progressPercentage).toBe(100);
  });

  it(`concorrência: duas conclusões no mesmo projeto ao mesmo tempo, em ${PAIRS} projetos`, async () => {
    const projects: Array<{ id: string; tasks: string[] }> = [];
    for (let i = 0; i < PAIRS; i++) {
      const id = await createProject(`Par ${i}`);
      projects.push({ id, tasks: await createTasks(id, 2) });
    }
    const ledgerBefore = await completedEntries();

    const started = Date.now();
    await Promise.all(
      projects.flatMap((p) => p.tasks.map((t) => api().patch(`/tasks/${t}/conclude`).expect(200))),
    );
    const httpMs = Date.now() - started;

    await eventually(completedEntries, (n) => n - ledgerBefore >= PAIRS * 2);
    const progress = await Promise.all(
      projects.map((p) =>
        eventually(
          async () => (await api().get(`/projects/${p.id}`).expect(200)).body,
          (body: { progressPercentage?: number }) => body.progressPercentage === 100,
        ),
      ),
    );

    results.concurrency = { projects: PAIRS, completions: PAIRS * 2, httpMs };
    expect((await completedEntries()) - ledgerBefore).toBe(PAIRS * 2);
    expect(progress.every((p: { progressPercentage?: number }) => p.progressPercentage === 100)).toBe(
      true,
    );
    expect(await failures()).toBe(0);
  });

  it(`SSE com ${SSE_CLIENTS} clientes: todos recebem, a rajada é juntada e nada fica pendurado`, async () => {
    const streams = Array.from({ length: SSE_CLIENTS }, () => openStream(port));
    const connectStarted = Date.now();
    await Promise.all(streams.map((s) => s.ready));
    const connectMs = Date.now() - connectStarted;

    // uma gravação: todos os clientes recebem o aviso do mural
    const writeAt = Date.now();
    await api().post('/tasks').send({ name: 'Aviso para todos', pomodorosPlanned: 1 }).expect(201);
    await eventually(
      async () => streams.every((s) => s.messages.some((m) => m.view === 'tasks')),
      Boolean,
      10_000,
    );
    const delays = streams
      .map((s) => (s.messages.find((m) => m.view === 'tasks')?.at ?? Infinity) - writeAt)
      .sort((a, b) => a - b);

    // rajada de 100 gravações: os avisos saem juntados (150 ms), não um por gravação
    const before = streams.map((s) => s.messages.filter((m) => m.view === 'tasks').length);
    const burstStarted = Date.now();
    await Promise.all(
      Array.from({ length: 100 }, (_, i) =>
        api()
          .post('/tasks')
          .send({ name: `Rajada ${i}`, pomodorosPlanned: 1 })
          .expect(201),
      ),
    );
    const burstWriteMs = Date.now() - burstStarted;
    await new Promise((r) => setTimeout(r, 600));
    const perClient = streams.map(
      (s, i) => s.messages.filter((m) => m.view === 'tasks').length - before[i],
    );

    streams.forEach((s) => s.close());
    const live = app.get(LiveUpdatesService);
    const subject = (live as unknown as { messages: { observed: boolean } }).messages;
    await eventually(async () => !subject.observed, Boolean, 5000);

    results.sse = {
      clients: SSE_CLIENTS,
      connectMs,
      firstNoticeP50Ms: percentile(delays, 50),
      firstNoticeP95Ms: percentile(delays, 95),
      firstNoticeMaxMs: delays[delays.length - 1],
      burstWrites: 100,
      burstWriteMs,
      noticesPerClientForBurst: { min: Math.min(...perClient), max: Math.max(...perClient) },
    };

    expect(delays.every(Number.isFinite)).toBe(true);
    expect(Math.min(...perClient)).toBeGreaterThanOrEqual(1);
    // juntados: bem menos avisos que gravações
    expect(Math.max(...perClient)).toBeLessThan(50);
    expect(subject.observed).toBe(false);
  });
});
