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

  describe('sem prazo e repetição comum (Fase 17B, item 5)', () => {
    const all = async () => (await http.get('/tasks').expect(200)).body as Array<Record<string, any>>;
    const edit = async (id: string, body: Record<string, unknown>) =>
      (await http.patch(`/tasks/${id}`).send(body).expect(200)).body;
    const conclude = (id: string) => http.patch(`/tasks/${id}/conclude`).send({}).expect(200);
    const localDay = (days: number) => {
      const now = new Date();
      return new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12).toISOString();
    };

    it('nasce sem prazo, ganha um sem contar adiamento e volta a ficar sem', async () => {
      const task = await createTask({ name: 'Ler o manual', deadline: null });
      expect(task.deadline).toBeUndefined();
      expect((await http.get(`/tasks/${task._id}`).expect(200)).body.deadline).toBeUndefined();

      const dated = await edit(task._id, { deadline: dayOffset(5) });
      expect(dated).toMatchObject({ deadline: dayOffset(5), postponeCount: 0 });
      expect((await edit(task._id, { deadline: null })).deadline).toBeUndefined();
    });

    it('quem não diz o prazo continua recebendo a data de hoje', async () => {
      const { body } = await http
        .post('/tasks')
        .send({ name: 'Da IA', pomodorosPlanned: 1 })
        .expect(201);
      expect(new Date(body.deadline).getTime()).toBeLessThanOrEqual(Date.now());
    });

    it('sem prazo vai para o fim das listas por prazo e não quebra o dia, o jogo nem o encerramento', async () => {
      const project = await createProject();
      await createTask({ name: 'Sem', project, deadline: null });
      await createTask({ name: 'Com', project });
      const micro = (await http.get(`/projects/${project}/micro-tasks`).expect(200)).body;
      expect(micro.map((t: { name: string }) => t.name)).toEqual(['Com', 'Sem']);

      const day = dayOffset(0).slice(0, 10);
      await http.get(`/day-plan?date=${day}`).expect(200);
      await http.get(`/projects/${project}/gantt-data`).expect(200);
      await http.get(`/projects/${project}/pace`).expect(200);
      const closing = (await http.get(`/closing/${USER}/day?date=${day}`).expect(200)).body;
      expect(closing.pending).toEqual([]);
      expect(closing.suggestions).toHaveLength(2);
    });

    it('alguns dias depois de concluir, volta uma só vez, e concluir de novo não duplica', async () => {
      const task = await createTask({
        name: 'Trocar o filtro',
        deadline: null,
        repeat: { mode: 'after-done', days: 30 },
        checklist: [{ item: 'Comprar', completed: true }],
      });
      expect(task.repeat).toEqual({ mode: 'after-done', days: 30 });
      await conclude(task._id);
      await conclude(task._id);

      const open = (await all()).filter((t) => !t.isConcluded);
      expect(open).toHaveLength(1);
      expect(open[0]).toMatchObject({
        name: 'Trocar o filtro',
        status: 'todo',
        deadline: localDay(30),
        repeat: { mode: 'after-done', days: 30, previousId: task._id },
        checklist: [{ item: 'Comprar', completed: false }],
      });
      expect(open[0].recurringRule).toBeUndefined();
      expect((await http.get('/habits/dashboard').expect(200)).body.totalHabits).toBe(0);
    });

    it('todo ano, a data não anda quando esta vez é adiada; sem repetir, não volta', async () => {
      const task = await createTask({ name: 'Renovar', repeat: { mode: 'yearly' } });
      await edit(task._id, { deadline: dayOffset(9) });
      await conclude(task._id);
      const [next] = (await all()).filter((t) => !t.isConcluded);
      const expected = new Date(dayOffset(3));
      expected.setUTCFullYear(expected.getUTCFullYear() + 1);
      expect(next.deadline).toBe(expected.toISOString());

      expect((await edit(next._id, { repeat: null })).repeat).toBeUndefined();
      await conclude(next._id);
      expect((await all()).every((t) => t.isConcluded)).toBe(true);
    });

    it('dias inválidos são recusados, e virar hábito troca uma repetição pela outra', async () => {
      const bad = { name: 'X', pomodorosPlanned: 1, repeat: { mode: 'after-done' } };
      await http.post('/tasks').send(bad).expect(400);

      const task = await createTask({ name: 'Alongar', deadline: null, repeat: { mode: 'yearly' } });
      const habit = await edit(task._id, { recurringRule: { frequency: 'daily', interval: 1 } });
      expect(habit.repeat).toBeUndefined();
      expect(habit.deadline).toBeDefined();
      expect((await edit(task._id, { deadline: null })).deadline).toBe(habit.deadline);
    });
  });

  describe('lixeira e guardadas (Fase 17, item 43)', () => {
    const archive = async () => (await http.get('/task-archive').expect(200)).body;
    const restore = (id: string) => http.post(`/task-archive/${id}/restore`);
    const names = (items: Array<{ name: string }>) => items.map((item) => item.name).sort();

    it('a apagada some das listas, fica na lixeira e volta com o mesmo id', async () => {
      const project = await createProject();
      const task = await createTask({ name: 'Escrever', project });
      const before = (await http.get(`/tasks/${task._id}`).expect(200)).body;
      await http.delete(`/tasks/item/${task._id}`).expect(200);

      expect((await http.get('/tasks').expect(200)).body).toEqual([]);
      const { trashed } = await archive();
      expect(trashed).toEqual([
        expect.objectContaining({ id: task._id, name: 'Escrever', projectId: project, daysLeft: 30 }),
      ]);

      await restore(task._id).expect(200);
      expect((await http.get(`/tasks/${task._id}`).expect(200)).body).toEqual(before);
      expect(names((await http.get('/tasks').expect(200)).body)).toEqual(['Escrever']);
      expect((await archive()).trashed).toEqual([]);
      await restore(new Types.ObjectId().toHexString()).expect(404);
    });

    it('os vínculos voltam, mesmo com as duas pontas apagadas', async () => {
      const project = await createProject();
      const a = await createTask({ name: 'A', project });
      const b = await createTask({ name: 'B', project });
      const links = () => conn.collection('taskdependencies').find().toArray();
      await conn.collection('taskdependencies').insertOne({
        taskId: b._id,
        dependsOnTaskId: a._id,
        projectId: project,
        relationship: 'finish-to-start',
      });

      await http.delete(`/tasks/item/${a._id}`).expect(200);
      expect(await eventually(links, (l) => l.length === 0)).toEqual([]);
      await http.delete(`/tasks/item/${b._id}`).expect(200);
      await settle();

      await restore(a._id).expect(200);
      expect(await links()).toEqual([]);
      await restore(b._id).expect(200);
      expect(await links()).toEqual([
        expect.objectContaining({ taskId: b._id, dependsOnTaskId: a._id }),
      ]);
    });

    it('sem o projeto, a tarefa volta sem projeto', async () => {
      const project = await createProject();
      const task = await createTask({ name: 'Órfã', project });
      await http.delete(`/projects/${project}?deleteTasks=true`).expect(200);
      expect(names((await archive()).trashed)).toEqual(['Órfã']);

      expect((await restore(task._id).expect(200)).body.project ?? null).toBeNull();
    });

    it('a guardada aparece em "Um dia" e volta ao mural, venha de onde vier', async () => {
      const someday = async () => (await http.get('/someday').expect(200)).body.items;
      for (const shelf of ['parked', 'archived']) {
        const task = await createTask({ name: 'Antiga' });
        await conn
          .collection('tasks')
          .updateOne(
            { _id: new Types.ObjectId(task._id) },
            { $set: { shelf, shelvedDay: '2026-12-20' } },
          );
        expect(await someday()).toEqual([
          { id: task._id, kind: 'task', name: 'Antiga', projectId: null, since: '2026-12-20' },
        ]);

        expect((await restore(task._id).expect(200)).body.shelf ?? null).toBeNull();
        expect(await someday()).toEqual([]);
      }
    });

    it('hábito: o modelo volta junto, e não entram duas ocorrências abertas', async () => {
      const habit = { name: 'Beber água', microTaskType: 'habit', deadline: dayOffset(0) };
      const recurringRule = { frequency: 'daily', interval: 1 };
      const template = await createTask({ ...habit, recurringRule });
      const occurrence = (n: number) => ({
        ...habit,
        parentRecurringId: template._id,
        isRecurringInstance: true,
        deadline: dayOffset(n),
      });
      const [first, second] = [await createTask(occurrence(0)), await createTask(occurrence(1))];
      await conn.collection('tasks').updateMany(
        { _id: { $in: [first, second].map((t) => new Types.ObjectId(String(t._id))) } },
        {
          $set: {
            parentRecurringId: new Types.ObjectId(String(template._id)),
            isRecurringInstance: true,
          },
        },
      );
      for (const t of [first, second, template]) await http.delete(`/tasks/item/${t._id}`).expect(200);
      expect((await archive()).trashed).toHaveLength(2);

      await restore(second._id).expect(200);
      expect((await http.get('/tasks').expect(200)).body).toHaveLength(2);
      const refused = await restore(first._id).expect(409);
      expect(refused.body.message).toContain('já tem uma ocorrência aberta');
      expect(names((await archive()).trashed)).toEqual(['Beber água']);
    });
  });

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
  describe('pomodoro reenviado (Fase 17, item 21)', () => {
    it('o mesmo pedido soma uma vez só, e a lista das operações não vai na resposta', async () => {
      const task = await createTask({ name: 'Reenvio' });
      const send = (operationId?: string) =>
        http
          .patch(`/tasks/${task._id}/increment-pomodoro`)
          .send(operationId ? { operationId } : {})
          .expect(200);

      await send('operacao-0001');
      const again = (await send('operacao-0001')).body;
      expect(again.pomodorosDid).toBe(1);
      expect(again.pomodoroOperations).toBeUndefined();

      // um envio guardado antes desta mudança não tem operação e continua valendo
      expect((await send()).body.pomodorosDid).toBe(2);
      expect((await send('operacao-0002')).body.pomodorosDid).toBe(3);
    });
  });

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
    async function createHabit(name = 'Ler 20 minutos', deadline = dayOffset(0)) {
      const res = await http.post('/tasks/habit/create').send({
        name,
        pomodorosPlanned: 1,
        deadline,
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

    // Fase 2, requisitos 19 a 22
    const dayOf = (value: unknown) => new Date(value as string).toISOString().slice(0, 10);
    const streakOf = async (seriesId: string) =>
      (await http.get(`/tasks/${seriesId}/streak`).expect(200)).body;

    it('pular duas vezes, ou pular uma já concluída, não duplica nem muda o histórico', async () => {
      const first = await createHabit();
      const seriesId = String(first.parentRecurringId);
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      await http.post(`/tasks/${first._id}/skip`).expect(201);
      const [done, next] = await occurrencesOf(seriesId);
      expect(done.recurringState).toBe('completed');

      await http.post(`/tasks/${String(next._id)}/skip`).expect(201);
      await http.post(`/tasks/${String(next._id)}/skip`).expect(201);
      expect(await occurrencesOf(seriesId)).toHaveLength(3);
    });

    it('concluir um hábito atrasado marca a próxima de hoje em diante e conta os dias em branco', async () => {
      const first = await createHabit('Atrasado', dayOffset(-10));
      const seriesId = String(first.parentRecurringId);
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      const [, next] = await occurrencesOf(seriesId);
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      expect(new Date(next.deadline).getTime()).toBeGreaterThanOrEqual(today.getTime());
      expect(next.recurringMissedBefore).toBeGreaterThanOrEqual(8);
      expect((await streakOf(seriesId)).currentStreak).toBe(0);
    });

    it('adiar já deixa a próxima marcada, e concluir a adiada não cria outra', async () => {
      const first = await createHabit();
      const seriesId = String(first.parentRecurringId);
      await http
        .patch(`/tasks/${first._id}`)
        .send({ deadline: dayOffset(3) })
        .expect(200);
      // sem esperar: a tela recarrega assim que a resposta chega
      const occurrences = await occurrencesOf(seriesId);
      expect(occurrences.map((o) => dayOf(o.deadline))).toEqual([
        dayOf(dayOffset(3)),
        dayOf(dayOffset(4)),
      ]);

      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      await settle();
      expect(await occurrencesOf(seriesId)).toHaveLength(2);
    });

    it('a sequência cresce a cada conclusão, com a próxima ainda aberta', async () => {
      const first = await createHabit('Sequência', dayOffset(-2));
      const seriesId = String(first.parentRecurringId);
      // em dia: cada uma feita na data dela
      await conn
        .collection('tasks')
        .updateOne({ _id: oid(first._id) }, { $set: { deadline: new Date(dayOffset(0)) } });
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      const next = (await occurrencesOf(seriesId)).find((o) => !o.isConcluded)!;
      await http.patch(`/tasks/${String(next._id)}/conclude`).expect(200);

      expect(await streakOf(seriesId)).toMatchObject({ currentStreak: 2, aderencePercent: 100 });
      const dashboard = (await http.get('/habits/dashboard').expect(200)).body;
      expect(dashboard).toMatchObject({ totalHabits: 1, activeHabits: 1 });
      expect(dashboard.habits[0]).toMatchObject({ id: seriesId, completedCount: 2, state: 'active' });
    });

    it('editar uma ocorrência não muda as próximas; editar a série muda as abertas e as próximas', async () => {
      const first = await createHabit('Original');
      const seriesId = String(first.parentRecurringId);
      const weekly = { frequency: 'weekly', interval: 1 };
      await http
        .patch(`/tasks/${first._id}`)
        .send({ name: 'Só hoje', recurringRule: weekly })
        .expect(200);
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      const [done, next] = await occurrencesOf(seriesId);
      expect(done).toMatchObject({ name: 'Só hoje', recurringRule: { frequency: 'daily' } });
      expect(next).toMatchObject({ name: 'Original', recurringRule: { frequency: 'daily' } });

      await http
        .patch(`/tasks/${String(next._id)}/series`)
        .send({ name: 'Nova série', recurringRule: weekly })
        .expect(200);
      await http.patch(`/tasks/${String(next._id)}/conclude`).expect(200);
      const after = await occurrencesOf(seriesId);
      expect(after.map((o) => [o.name, o.recurringRule.frequency])).toEqual([
        ['Só hoje', 'daily'],
        ['Nova série', 'weekly'],
        ['Nova série', 'weekly'],
      ]);
      expect(+new Date(after[2].deadline) - +new Date(after[1].deadline)).toBe(7 * 86_400_000);
    });

    it('editar a série e adiar no mesmo pedido: a seguinte já nasce com o nome e a repetição novos', async () => {
      const first = await createHabit('Antes');
      await http
        .patch(`/tasks/${first._id}/series`)
        .send({
          name: 'Depois',
          deadline: dayOffset(2),
          recurringRule: { frequency: 'daily', interval: 5 },
        })
        .expect(200);
      const [edited, next] = await occurrencesOf(String(first.parentRecurringId));
      expect(edited.name).toBe('Depois');
      expect(next.name).toBe('Depois');
      expect(dayOf(next.deadline)).toBe(dayOf(dayOffset(5)));
    });

    it('série antiga: o modelo parado recebe o conteúdo da ocorrência atual antes de gerar a próxima', async () => {
      const first = await createHabit('Nome velho');
      await conn
        .collection('tasks')
        .updateOne(
          { _id: oid(first._id) },
          { $set: { name: 'Nome atual' }, $unset: { recurringDate: '' } },
        );
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      const occurrences = await occurrencesOf(String(first.parentRecurringId));
      expect(occurrences.map((o) => o.name)).toEqual(['Nome atual', 'Nome atual']);
    });

    it('pausar tira a ocorrência do jogo e retomar continua de hoje, sem quebrar a sequência', async () => {
      const first = await createHabit();
      const seriesId = String(first.parentRecurringId);
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      const open = (await occurrencesOf(seriesId)).find((o) => !o.isConcluded)!;

      await http.post(`/tasks/${String(open._id)}/series/pause`).expect(201);
      // o tempo passa com o hábito pausado
      const past = new Date(dayOffset(-5));
      await conn
        .collection('tasks')
        .updateOne({ _id: open._id }, { $set: { deadline: past, recurringDate: past } });
      expect((await http.get('/habits/dashboard').expect(200)).body.habits[0]).toMatchObject({
        state: 'paused',
        missedCount: 0,
      });

      const { occurrence } = (await http.post(`/tasks/${seriesId}/series/resume`).expect(201)).body;
      expect(occurrence._id).toBe(String(open._id));
      expect(occurrence.shelf).toBeUndefined();
      expect(+new Date(occurrence.deadline)).toBeGreaterThan(Date.now() - 86_400_000);
      expect((await streakOf(seriesId)).currentStreak).toBe(1);
    });

    it('encerrar para a série, guarda o histórico e dá para retomar', async () => {
      const first = await createHabit();
      const seriesId = String(first.parentRecurringId);
      await http.patch(`/tasks/${first._id}/conclude`).expect(200);
      await http.post(`/tasks/${first._id}/series/end`).expect(201);

      const kept = await occurrencesOf(seriesId);
      expect(kept.map((o) => o.recurringState)).toEqual(['completed']);

      await http.post(`/tasks/${first._id}/series/resume`).expect(201);
      expect(await occurrencesOf(seriesId)).toHaveLength(2);
      expect((await streakOf(seriesId)).currentStreak).toBe(1);
    });

    it('ligar o hábito numa tarefa que já existe a mantém visível, como primeira ocorrência', async () => {
      const task = await createTask({ name: 'Virou hábito' });
      const saved = (
        await http
          .patch(`/tasks/${task._id}`)
          .send({ microTaskType: 'habit', recurringRule: { frequency: 'weekdays', interval: 1 } })
          .expect(200)
      ).body;
      expect(saved).toMatchObject({
        isRecurringInstance: true,
        recurringRule: { frequency: 'weekdays' },
      });
      expect(saved.parentRecurringId).toBeTruthy();
      await http.patch(`/tasks/${task._id}/conclude`).expect(200);
      expect(await occurrencesOf(String(saved.parentRecurringId))).toHaveLength(2);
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
