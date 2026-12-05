/**
 * Testes de caracterização (Fase 7, Onda 0).
 *
 * Travam o comportamento ATUAL dos fluxos que a Fase 7 vai refatorar (eventos, repositórios, projeções). Sobem o
 * `AppModule` inteiro contra um MongoDB em memória e falam só por HTTP, então sobrevivem a qualquer mudança interna:
 * se um destes quebrar durante a refatoração, o comportamento mudou e isso precisa ser uma decisão, não um acidente.
 *
 * Os ouvintes de evento rodam fora da requisição (`async: true`): as verificações usam `eventually` para esperar por
 * eles. Nenhuma chamada chega ao Gemini (o executor recusa em ambiente de teste).
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// Sem esModuleInterop no Jest do Backend, o import padrão do supertest não funciona.
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';

async function eventually<T>(read: () => Promise<T>, ok: (value: T) => boolean, ms = 5000): Promise<T> {
  const started = Date.now();
  let last: T = await read();
  while (!ok(last)) {
    if (Date.now() - started > ms) return last;
    await new Promise((r) => setTimeout(r, 50));
    last = await read();
  }
  return last;
}

/** Espera os ouvintes assíncronos terminarem quando não há uma condição positiva para observar. */
const settle = () => new Promise((r) => setTimeout(r, 400));

function dayOffset(days: number): string {
  const d = new Date();
  d.setUTCHours(15, 0, 0, 0);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}

describe('Caracterização: ciclo de vida da tarefa (Fase 7, Onda 0)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    // O ambiente do processo vence o .env no ConfigModule: o teste nunca toca o banco de verdade.
    process.env.MONGODB_URI = mongo.getUri('characterization');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    // Trava de segurança: se por algum motivo o .env vencesse, parar antes de escrever qualquer coisa.
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
  });

  const ledger = (filter: Record<string, unknown> = {}) =>
    conn.collection('game_ledger').find(filter).toArray();

  /** O DTO aceita só o nome, mas o schema exige o resto: sem esses campos a rota responde 500 (ver análise B-07). */
  async function createProject(name = 'Projeto de teste') {
    const res = await http.post('/projects').send({
      name,
      description: 'caracterização',
      color: '#884422',
      startDate: dayOffset(-1),
      deadline: dayOffset(30),
      plannedHours: 10,
      shortTermGoal: 'curto',
      midTermGoal: 'médio',
      longTermGoal: 'longo',
      status: 'active',
      experience: 0,
      reward: 0,
    });
    if (res.status !== 201)
      throw new Error('POST /projects ' + res.status + ' ' + JSON.stringify(res.body));
    return res.body._id as string;
  }

  async function createTask(body: Record<string, unknown>) {
    const res = await http
      .post('/tasks')
      .send({ pomodorosPlanned: 2, priority: 3, difficult: 2, deadline: dayOffset(3), ...body })
      .expect(201);
    return res.body;
  }

  const getProject = async (id: string) => (await http.get(`/projects/${id}`).expect(200)).body;

  // ---------------------------------------------------------------------------------------------------------------
  describe('criar tarefa', () => {
    it('grava prêmio e experiência calculados de prioridade e dificuldade, e liga a tarefa ao projeto', async () => {
      const projectId = await createProject();
      const task = await createTask({ name: 'Escrever', project: projectId, priority: 3, difficult: 2 });

      expect(task).toMatchObject({ status: 'todo', isConcluded: false });
      // write.service: prize = prioridade*5 + dificuldade*2; experience = prioridade*2 + dificuldade*5 (P-06 muda isso)
      expect(task.prize).toBe(3 * 5 + 2 * 2);
      expect(task.experience).toBe(3 * 2 + 2 * 5);

      // A lista `project.tasks` não é mantida ao criar: a ligação vale pelo campo `task.project`.
      const listed = (await http.get(`/projects/${projectId}/tasks`).expect(200)).body;
      expect((Array.isArray(listed) ? listed : []).map((t: { _id: string }) => String(t._id))).toContain(
        String(task._id),
      );
      expect((await getProject(projectId)).tasks ?? []).toEqual([]);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('concluir tarefa (PATCH /tasks/:id/conclude)', () => {
    it('marca concluída, completa os pomodoros, dá XP pelo razão do jogo e atualiza o projeto', async () => {
      const projectId = await createProject();
      const task = await createTask({ name: 'Concluir', project: projectId, pomodorosPlanned: 2 });

      const done = (await http.patch(`/tasks/${task._id}/conclude`).expect(200)).body;
      expect(done).toMatchObject({ isConcluded: true, status: 'done' });
      expect(done.pomodorosDid).toBe(2);

      const entries = await eventually(
        () => ledger({ 'source.refId': String(task._id) }),
        (e) => e.length > 0,
      );
      expect(entries.map((e) => e.source?.event)).toContain('task.completed');
      expect(entries.every((e) => e.userId === USER)).toBe(true);

      const project = await eventually(
        () => getProject(projectId),
        (p) => p.progressPercentage === 100,
      );
      expect(project.progressPercentage).toBe(100);
    });

    it('concluir duas vezes não dá XP em dobro', async () => {
      const task = await createTask({ name: 'Duas vezes' });
      await http.patch(`/tasks/${task._id}/conclude`).expect(200);
      await eventually(
        () => ledger({ 'source.refId': String(task._id) }),
        (e) => e.length > 0,
      );
      await http.patch(`/tasks/${task._id}/conclude`).expect(200);
      await settle();

      const completed = (await ledger({ 'source.refId': String(task._id) })).filter(
        (e) => e.source?.event === 'task.completed',
      );
      expect(completed).toHaveLength(1);
    });

    it('concluir uma tarefa atrasada cria um alerta de desvio', async () => {
      const task = await createTask({ name: 'Atrasada', deadline: dayOffset(-5), pomodorosPlanned: 1 });
      await http.patch(`/tasks/${task._id}/increment-pomodoro`).expect(200);
      await http.patch(`/tasks/${task._id}/increment-pomodoro`).expect(200);
      await http.patch(`/tasks/${task._id}/increment-pomodoro`).expect(200);
      await http.patch(`/tasks/${task._id}/conclude`).expect(200);

      const alerts = await eventually(
        () =>
          conn
            .collection('taskalerts')
            .find({
              task: Types.ObjectId.createFromHexString(task._id),
            })
            .toArray(),
        (a) => a.length > 0,
        1500,
      );
      // hoje o alerta nasce dentro da requisição de concluir (a Onda A move para um ouvinte)
      expect(alerts.length).toBeGreaterThan(0);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('mover no kanban (PATCH /tasks/:id/status)', () => {
    it('todo → doing muda status e data do status, sem XP', async () => {
      const task = await createTask({ name: 'Mover' });
      const moved = (await http.patch(`/tasks/${task._id}/status`).send({ status: 'doing' }).expect(200))
        .body;
      expect(moved).toMatchObject({ status: 'doing', isConcluded: false });
      await settle();
      expect(await ledger({ 'source.refId': String(task._id) })).toHaveLength(0);
    });

    it('mover para done conclui a tarefa e dá XP', async () => {
      const projectId = await createProject();
      const task = await createTask({ name: 'Arrastar até done', project: projectId });
      const moved = (await http.patch(`/tasks/${task._id}/status`).send({ status: 'done' }).expect(200))
        .body;
      expect(moved).toMatchObject({ status: 'done', isConcluded: true });
      const entries = await eventually(
        () => ledger({ 'source.refId': String(task._id) }),
        (e) => e.length > 0,
      );
      expect(entries.length).toBeGreaterThan(0);
    });

    it('BUG ATUAL: tarefa sem projeto concluída fica concluída mas com status "todo"', async () => {
      // `updateTaskToConcludedStatus` só põe `status: 'done'` quando a tarefa tem projeto. Vale para a rota de
      // concluir e para o arrasto. Registrado aqui para a correção ser uma decisão (ver PHASE7_BASELINE.md).
      const task = await createTask({ name: 'Solta' });
      const moved = (await http.patch(`/tasks/${task._id}/status`).send({ status: 'done' }).expect(200))
        .body;
      expect(moved).toMatchObject({ isConcluded: true, status: 'todo' });
      const concluded = await createTask({ name: 'Solta 2' });
      expect((await http.patch(`/tasks/${concluded._id}/conclude`).expect(200)).body).toMatchObject({
        isConcluded: true,
        status: 'todo',
      });
    });

    it('tarefa concluída não sai de done', async () => {
      const task = await createTask({ name: 'Presa em done' });
      await http.patch(`/tasks/${task._id}/conclude`).expect(200);
      await http.patch(`/tasks/${task._id}/status`).send({ status: 'doing' }).expect(400);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('hábitos recorrentes', () => {
    const oid = (id: string) => Types.ObjectId.createFromHexString(id);
    const occurrencesOf = (parentId: string) =>
      conn
        .collection('tasks')
        .find({ parentRecurringId: oid(parentId), isRecurringInstance: true })
        .toArray();

    /**
     * Como a criação pela rota quebra (teste abaixo), os hábitos dos outros testes nascem direto no banco, no formato
     * que o serviço gravaria: um modelo com a regra e uma ocorrência pendente apontando para ele.
     */
    async function seedHabit() {
      const now = new Date();
      const base = {
        name: 'Ler 20 minutos',
        checklist: [
          { text: 'Abrir o livro', completed: true },
          { text: 'Ler 20 minutos', completed: true },
          { text: 'Anotar uma ideia', completed: true },
        ],
        pomodorosPlanned: 1,
        pomodorosDid: 0,
        priority: 2,
        difficult: 1,
        experience: 9,
        prize: 12,
        isConcluded: false,
        late: false,
        recurrency: 'daily',
        microTaskType: 'habit',
        recurringRule: { frequency: 'daily', interval: 1, daysOfWeek: [], exceptions: [] },
        status: 'todo',
        statusUpdatedAt: now,
        kanbanOrder: 0,
        createdAt: now,
      };
      const template = await conn.collection('tasks').insertOne({
        ...base,
        deadline: new Date(dayOffset(0)),
        isRecurringInstance: false,
        recurringState: 'pending',
      });
      const occurrence = await conn.collection('tasks').insertOne({
        ...base,
        deadline: new Date(dayOffset(0)),
        isRecurringInstance: true,
        recurringState: 'pending',
        parentRecurringId: template.insertedId,
      });
      return { parentId: String(template.insertedId), occurrenceId: String(occurrence.insertedId) };
    }

    it('BUG ATUAL: criar hábito pela rota responde 500 e deixa só o modelo gravado', async () => {
      // `assembleOccurrencePayload` espalha (`...task`) um documento Mongoose, que não carrega os campos como
      // propriedades próprias: a primeira ocorrência sai sem nome e a validação falha. No banco real há um modelo
      // ("Teste", 18/11/2026) sem nenhuma ocorrência, compatível com isso.
      const res = await http.post('/tasks/habit/create').send({
        name: 'Ler 20 minutos',
        pomodorosPlanned: 1,
        deadline: dayOffset(0),
        microTaskType: 'habit',
        recurringRule: { frequency: 'daily', interval: 1, daysOfWeek: [], exceptions: [] },
        checklist: ['Abrir o livro', 'Ler 20 minutos', 'Anotar uma ideia'],
        autoGenerateChecklist: false,
      });
      expect(res.status).toBe(500);
      const saved = await conn.collection('tasks').find({ name: 'Ler 20 minutos' }).toArray();
      expect(saved.map((t) => Boolean(t.isRecurringInstance))).toEqual([false]);
    });

    it('BUG ATUAL: concluir pela rota de concluir grava a conclusão, responde 500 e não cria a próxima', async () => {
      const { parentId, occurrenceId } = await seedHabit();
      const res = await http.patch(`/tasks/${occurrenceId}/conclude`);
      await settle();
      const occurrences = await occurrencesOf(parentId);
      // BUG ATUAL: a conclusão é gravada, mas agendar a próxima ocorrência quebra (mesmo espalhamento do documento)
      // e a rota responde 500. Nenhuma ocorrência nova.
      expect(res.status).toBe(500);
      expect(occurrences.find((o) => String(o._id) === occurrenceId)?.isConcluded).toBe(true);
      expect(occurrences).toHaveLength(1);
    });

    it('BUG ATUAL: concluir arrastando para done não cria a próxima ocorrência', async () => {
      // Hoje `moveTaskStatus` chama o `markAsConcluded` do serviço de conclusão, que não agenda a próxima ocorrência
      // (quem agenda é o `TasksService.markAsConcluded`). A Onda A (ouvinte de hábito) deve igualar os dois caminhos.
      const { parentId, occurrenceId } = await seedHabit();
      const res = await http.patch(`/tasks/${occurrenceId}/status`).send({ status: 'done' });
      await settle();
      const occurrences = await occurrencesOf(parentId);
      // BUG ATUAL: responde 200, mas não agenda a próxima ocorrência.
      expect(res.status).toBe(200);
      expect(occurrences).toHaveLength(1);
    });

    it('BUG ATUAL: pular registra no razão sem XP, responde 500 e não cria a próxima', async () => {
      const { parentId, occurrenceId } = await seedHabit();
      const res = await http.post(`/tasks/${occurrenceId}/skip`);
      const entries = await eventually(
        () => ledger({ 'source.refId': occurrenceId }),
        (e) => e.length > 0,
      );
      const occurrences = await occurrencesOf(parentId);
      // O pulo vai para o razão sem XP. BUG ATUAL: agendar a próxima quebra e a rota responde 500.
      expect(entries.map((e) => e.kind)).toEqual(['habit-skipped']);
      expect(entries[0]?.deltas?.xp ?? 0).toBe(0);
      expect(res.status).toBe(500);
      expect(occurrences).toHaveLength(1);
    });
  });

  // ---------------------------------------------------------------------------------------------------------------
  describe('ciclo do projeto', () => {
    it('encerrar arquiva o projeto e reabrir devolve o status anterior', async () => {
      const projectId = await createProject('Projeto com ciclo');
      await createTask({ name: 'Aberta', project: projectId });
      const statusBefore = (await getProject(projectId)).status;

      const cycle = (
        await http
          .post(`/cycles/${USER}/projects/${projectId}/close`)
          .send({ outcome: 'failed', causes: 'teste', learnings: 'teste', keepLoot: true })
      ).body;
      expect(cycle?._id).toBeDefined();

      const archived = await eventually(
        () => getProject(projectId),
        (p) => p.status === 'archived' || Boolean(p.archivedByCycle),
      );
      expect(archived.archivedByCycle?.cycleId).toBe(String(cycle._id));

      await http.post(`/cycles/${USER}/${cycle._id}/reopen`).expect(201);
      const back = await eventually(
        () => getProject(projectId),
        (p) => !p.archivedByCycle,
      );
      expect(back.status).toBe(statusBefore);
      expect(back.archivedByCycle ?? null).toBeNull();
    });
  });
});
