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
    // Os ouvintes do teste anterior rodam depois da resposta; apagar o banco com eles em andamento fazia
    // `DeviationAlertListener` falhar com "Task not found" e gravar uma falha que pertence ao teste seguinte.
    await settle();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
  });

  const ledger = (filter: Record<string, unknown> = {}) =>
    conn.collection('game_ledger').find(filter).toArray();

  /** O DTO aceita só o nome, mas o schema exige o resto (sem eles a rota responde 400, teste no fim). */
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
    it('grava prioridade e dificuldade sem prêmio nem experiência, e liga a tarefa ao projeto', async () => {
      const projectId = await createProject();
      const task = await createTask({ name: 'Escrever', project: projectId, priority: 3, difficult: 2 });

      expect(task).toMatchObject({ status: 'todo', isConcluded: false, priority: 3, difficult: 2 });
      // P-06 (Onda A): a recompensa sai só do jogo; `prize` e `experience` ficaram como campos antigos, sem cálculo
      expect(task.prize ?? 0).toBe(0);
      expect(task.experience ?? 0).toBe(0);
      // P-03: a tarefa nova já tem dono
      expect(task.userId).toBe('default-user');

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
      // desde a Onda A o alerta nasce no `DeviationAlertListener`, depois da resposta
      expect(alerts.length).toBeGreaterThan(0);
    });

    it('a falha de um ouvinte não desfaz a conclusão, fica guardada e o reprocessamento resolve', async () => {
      const { DeviationDetectionService } = await import('@src/tasks/services/monitoring');
      const { EventFailuresService } = await import('@src/shared/events');
      const detection = app.get(DeviationDetectionService);
      const spy = jest
        .spyOn(detection, 'generateDeviationAlert')
        .mockRejectedValueOnce(new Error('detector fora do ar'));

      const task = await createTask({ name: 'Ouvinte falha' });
      const done = (await http.patch(`/tasks/${task._id}/conclude`).expect(200)).body;
      expect(done).toMatchObject({ isConcluded: true, status: 'done' });

      // Só as falhas desta tarefa: um ouvinte do teste anterior ainda pode gravar a dele depois do `beforeEach`
      // limpar o banco, e contá-la aqui fazia o teste falhar de vez em quando.
      const failures = await eventually(
        async () =>
          (
            await conn.collection('event_failures').find({ eventName: 'task.completed' }).toArray()
          ).filter(
            (f) => String((f.payload as { task?: { _id?: unknown } })?.task?._id) === String(task._id),
          ),
        (f) => f.length > 0,
      );
      expect(failures).toHaveLength(1);
      expect(failures[0]).toMatchObject({
        listener: 'DeviationAlertListener.onTaskCompleted',
        status: 'pending',
        attempts: 1,
        lastError: { message: 'detector fora do ar' },
      });
      // os outros ouvintes do mesmo evento seguiram: o XP entrou
      const xp = await eventually(
        () => ledger({ 'source.refId': String(task._id) }),
        (e) => e.length > 0,
      );
      expect(xp).toHaveLength(1);

      const summary = await app.get(EventFailuresService).replayPending();
      expect(summary).toMatchObject({ tried: 1, resolved: 1 });
      expect((await conn.collection('event_failures').findOne({}))?.status).toBe('resolved');
      spy.mockRestore();
    });
  });

  describe('desvio de tempo e impacto (Fase 2, requisitos 12 e 18)', () => {
    it('vários pomodoros além do limite deixam um alerta só, e a ficha lê o desvio', async () => {
      const task = await createTask({ name: 'Passou do tempo', pomodorosPlanned: 1 });
      for (let i = 0; i < 3; i += 1) {
        await http.patch(`/tasks/${task._id}/increment-pomodoro`).expect(200);
      }
      const read = () =>
        conn
          .collection('taskalerts')
          .find({ task: Types.ObjectId.createFromHexString(task._id) })
          .toArray();
      await eventually(read, (a) => a.length > 0);
      await settle();
      const alerts = await read();
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toMatchObject({ kind: 'deviation', isRead: false });
      expect(alerts[0].message).toContain('O tempo gasto passou');

      const deviation = (await http.get(`/tasks/${task._id}/deviation`).expect(200)).body;
      expect(deviation).toMatchObject({ isDeviated: true, actualMinutes: 75 });

      await http
        .patch(`/tasks/${task._id}`)
        .send({ pertOptimisticMinutes: 60, pertMostLikelyMinutes: 80, pertPessimisticMinutes: 100 })
        .expect(200);
      const adjusted = (await http.get(`/tasks/${task._id}/deviation`).expect(200)).body;
      expect(adjusted).toMatchObject({ isDeviated: false, expectedMinutes: 80 });
      // ajustar a estimativa não mexe no prazo
      expect((await http.get(`/tasks/${task._id}`).expect(200)).body.deadline).toBe(task.deadline);
    });

    it('mostra quem depende da tarefa e, ao excluir, apaga os vínculos', async () => {
      const project = await createProject();
      const [a, b, c] = [
        await createTask({ name: 'A', project }),
        await createTask({ name: 'B', project }),
        await createTask({ name: 'C', project }),
      ];
      const links = conn.collection('taskdependencies');
      await links.insertMany([
        { taskId: b._id, dependsOnTaskId: a._id, projectId: project },
        { taskId: c._id, dependsOnTaskId: b._id, projectId: project },
      ]);

      const impact = (await http.get(`/tasks/${a._id}/impact`).expect(200)).body;
      expect(impact.dependents.map((d: any) => [d.name, d.direct])).toEqual([
        ['B', true],
        ['C', false],
      ]);

      await http.delete(`/tasks/item/${a._id}`).expect(200);
      const left = await eventually(
        () => links.find().toArray(),
        (l) => l.length === 1,
      );
      expect(left.map((l) => l.taskId)).toEqual([c._id]);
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

    it('tarefa sem projeto concluída vai para done (pelo arrasto e pela rota)', async () => {
      // Antes da correção ficava `isConcluded: true` com `status: 'todo'` (bug 3 da linha de base).
      const task = await createTask({ name: 'Solta' });
      const moved = (await http.patch(`/tasks/${task._id}/status`).send({ status: 'done' }).expect(200))
        .body;
      expect(moved).toMatchObject({ isConcluded: true, status: 'done' });
      const concluded = await createTask({ name: 'Solta 2' });
      const done = (await http.patch(`/tasks/${concluded._id}/conclude`).expect(200)).body;
      expect(done).toMatchObject({ isConcluded: true, status: 'done' });
      // a ordem em "done" conta entre as tarefas soltas
      expect(done.kanbanOrder).toBe(moved.kanbanOrder + 1);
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
        .sort({ deadline: 1 })
        .toArray();

    /** Cria o hábito pela rota, como o Frontend (`stores/task.ts`, `createHabit`). Devolve a primeira ocorrência. */
    async function createHabit(name = 'Ler 20 minutos') {
      const res = await http.post('/tasks/habit/create').send({
        name,
        pomodorosPlanned: 1,
        deadline: dayOffset(0),
        microTaskType: 'habit',
        recurringRule: { frequency: 'daily', interval: 1, daysOfWeek: [], exceptions: [] },
        checklist: ['Abrir o livro', 'Ler 20 minutos', 'Anotar uma ideia'],
        autoGenerateChecklist: false,
      });
      if (res.status !== 201) throw new Error(`POST habit ${res.status} ${JSON.stringify(res.body)}`);
      return res.body as { _id: string; parentRecurringId: string; name: string };
    }

    it('criar hábito grava o modelo e a primeira ocorrência, com os campos do modelo', async () => {
      // Antes da correção respondia 500 e gravava só o modelo (bug 1 da linha de base).
      const first = await createHabit();
      expect(first).toMatchObject({
        name: 'Ler 20 minutos',
        isRecurringInstance: true,
        recurringState: 'pending',
        status: 'todo',
        isConcluded: false,
      });

      const saved = await conn.collection('tasks').find({ name: 'Ler 20 minutos' }).toArray();
      const template = saved.find((t) => !t.isRecurringInstance);
      expect(saved).toHaveLength(2);
      expect(String(first.parentRecurringId)).toBe(String(template?._id));
      expect(String(first._id)).not.toBe(String(template?._id));
      expect((await occurrencesOf(String(template?._id)))[0]?.checklist).toHaveLength(3);
    });

    it('concluir pela rota marca a ocorrência e cria a próxima, um dia depois', async () => {
      const first = await createHabit();
      const parentId = String(first.parentRecurringId);

      await http.patch(`/tasks/${first._id}/conclude`).expect(200);

      const occurrences = await eventually(
        () => occurrencesOf(parentId),
        (o) => o.length === 2,
      );
      expect(occurrences).toHaveLength(2);
      expect(occurrences[0]).toMatchObject({ isConcluded: true, recurringState: 'completed' });
      expect(occurrences[1]).toMatchObject({
        name: 'Ler 20 minutos',
        isConcluded: false,
        recurringState: 'pending',
        status: 'todo',
      });
      const gapDays =
        (new Date(occurrences[1].deadline).getTime() - new Date(occurrences[0].deadline).getTime()) /
        86_400_000;
      expect(gapDays).toBe(1);
    });

    it('concluir arrastando para done também cria a próxima', async () => {
      // Antes só a rota de concluir agendava (bug 2 da linha de base).
      const first = await createHabit();
      await http.patch(`/tasks/${first._id}/status`).send({ status: 'done' }).expect(200);
      const occurrences = await eventually(
        () => occurrencesOf(String(first.parentRecurringId)),
        (o) => o.length === 2,
      );
      expect(occurrences).toHaveLength(2);
    });

    it('concluir de novo uma ocorrência já concluída não cria outra', async () => {
      const first = await createHabit();
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      await settle();
      expect(await occurrencesOf(String(first.parentRecurringId))).toHaveLength(2);
    });

    it('pular registra no razão sem XP e cria a próxima', async () => {
      const first = await createHabit();
      const res = await http.post(`/tasks/${first._id}/skip`).expect(201);
      expect(res.body).toMatchObject({ recurringState: 'skipped', isConcluded: true, status: 'done' });

      const entries = await eventually(
        () => ledger({ 'source.refId': String(first._id) }),
        (e) => e.length > 0,
      );
      expect(entries.map((e) => e.kind)).toEqual(['habit-skipped']);
      expect(entries[0]?.deltas?.xp ?? 0).toBe(0);
      expect(await occurrencesOf(String(first.parentRecurringId))).toHaveLength(2);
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

  // ---------------------------------------------------------------------------------------------------------------
  describe('dados recusados pelo banco', () => {
    it('projeto sem os campos que o schema exige responde 400 com a lista do que falta', async () => {
      // Antes respondia 500 (bug 4 da linha de base): o DTO aceita só o nome e o schema exige mais.
      const res = await http.post('/projects').send({ name: 'Só o nome' }).expect(400);
      expect(res.body.statusCode).toBe(400);
      expect(res.body.message).toEqual(
        expect.arrayContaining([expect.stringContaining('color'), expect.stringContaining('status')]),
      );
    });

    it('id que não é ObjectId responde 400', async () => {
      await http.get('/projects/nao-e-um-id').expect(400);
    });
  });
});
