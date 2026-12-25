import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import { TaskSchema } from '@src/tasks/schemas/task.schema';
import { TaskTrashSchema } from '@src/tasks/schemas/task-trash.schema';
import { MongooseTaskRepository } from '@src/tasks/repositories/mongoose-task.repository';
import type { TaskRepository } from '@src/tasks/repositories/task.repository';
import type { TaskDraft } from '@src/tasks/domain/task.types';
import { InMemoryTaskRepository } from '../../helpers/repositories';

/**
 * Contrato do `TaskRepository` (Fase 7, item 6): os mesmos cenários rodam contra o repositório do Mongoose, num banco
 * em memória, e contra o repositório em memória que os testes de serviço usam. Se o falso divergir do real, quebra
 * aqui, e não num teste de serviço que passa por engano.
 */

let server: MongoMemoryServer;
let conn: Connection;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  conn = await mongoose.createConnection(server.getUri()).asPromise();
});

afterAll(async () => {
  await conn?.close();
  await server?.stop();
});

const day = (iso: string) => new Date(`${iso}T12:00:00.000Z`);
const P1 = new Types.ObjectId().toHexString();
const P2 = new Types.ObjectId().toHexString();

const implementations: Array<[string, () => Promise<TaskRepository>]> = [
  [
    'Mongoose',
    async () => {
      const model = conn.models.Task ?? conn.model('Task', TaskSchema);
      const trash = conn.models.TaskTrash ?? conn.model('TaskTrash', TaskTrashSchema);
      await model.deleteMany({});
      await trash.deleteMany({});
      return new MongooseTaskRepository(model as never, trash as never);
    },
  ],
  ['em memória', async () => new InMemoryTaskRepository()],
];

describe.each(implementations)('TaskRepository (%s)', (_label, build) => {
  let repo: TaskRepository;

  const add = async (name: string, fields: Partial<TaskDraft> = {}) =>
    repo.create({ name, deadline: day('2026-12-10'), pomodorosPlanned: 1, ...fields });
  const names = (tasks: Array<{ name: string }>) => tasks.map((t) => t.name).sort();

  beforeEach(async () => {
    repo = await build();
  });

  it('cria e lê de volta o registro do domínio, com ids em texto e padrões', async () => {
    const created = await add('Ler', {
      project: P1,
      checklist: [{ item: 'a', completed: false, order: 0 }],
    });

    const found = await repo.findById(created.id);

    expect(found).toEqual(created);
    expect(found).toMatchObject({
      _id: created.id,
      project: P1,
      status: 'todo',
      kanbanOrder: 0,
      isConcluded: false,
      recurringState: 'pending',
      recurrency: 'no-recurrence',
      userId: 'default-user',
    });
    expect(typeof found?.id).toBe('string');
    expect(found).not.toHaveProperty('experience');
    expect(found).not.toHaveProperty('prize');
  });

  it('id que não é ObjectId não acha nada nem quebra', async () => {
    await add('Qualquer');
    expect(await repo.findById('lixo')).toBeNull();
    expect(await repo.find({ ids: ['lixo'] })).toEqual([]);
    expect(await repo.update('lixo', { name: 'x' })).toBeNull();
    expect(await repo.delete('lixo')).toBeNull();
  });

  it('projeto: um, nenhum e vários', async () => {
    await add('A', { project: P1 });
    await add('B', { project: P2 });
    await add('Solta');

    expect(names(await repo.find({ projectId: P1 }))).toEqual(['A']);
    expect(names(await repo.find({ projectId: null }))).toEqual(['Solta']);
    expect(names(await repo.find({ projectIds: [P1, P2] }))).toEqual(['A', 'B']);
    expect(await repo.count({ projectId: P1 })).toBe(1);
  });

  it('hierarquia, pacote da WBS e onda', async () => {
    const parent = await add('Pai');
    await add('Filha', { parentTaskId: parent.id, parentWbsNodeId: 'pkg-1', waveId: 'w1' });
    await add('Outra', { parentWbsNodeId: 'pkg-2', waveId: 'w2' });

    expect(names(await repo.find({ parentTaskId: parent.id }))).toEqual(['Filha']);
    expect(names(await repo.find({ parentWbsNodeId: 'pkg-1' }))).toEqual(['Filha']);
    expect(names(await repo.find({ waveId: 'w2' }))).toEqual(['Outra']);
  });

  it('série de hábito e hábitos', async () => {
    const template = await add('Modelo', { recurringRule: { frequency: 'daily', interval: 1 } });
    await add('Ocorrência', { parentRecurringId: template.id });
    await add('Hábito solto', { microTaskType: 'habit' });
    await add('Comum');

    expect(names(await repo.find({ recurringSeriesOf: template.id }))).toEqual(['Modelo', 'Ocorrência']);
    expect(names(await repo.find({ habit: true }))).toEqual(['Hábito solto', 'Modelo']);
  });

  it('situação: concluída, done e pulada', async () => {
    await add('Aberta');
    await add('Concluída', { isConcluded: true, status: 'done' });
    await add('Só no done', { status: 'done' });
    await add('Pulada', { isConcluded: true, recurringState: 'skipped' });

    expect(names(await repo.find({ concluded: false }))).toEqual(['Aberta', 'Só no done']);
    expect(names(await repo.find({ concluded: false, done: false }))).toEqual(['Aberta']);
    expect(names(await repo.find({ done: true }))).toEqual(['Concluída', 'Só no done']);
    expect(names(await repo.find({ concluded: true, skipped: false }))).toEqual(['Concluída']);
    expect(names(await repo.find({ status: 'done' }))).toEqual(['Concluída', 'Só no done']);
  });

  it('checklist: só as que têm item', async () => {
    await add('Com', { checklist: [{ item: 'a', completed: false, order: 0 }] });
    await add('Vazia', { checklist: [] });
    await add('Sem');

    expect(names(await repo.find({ withChecklist: true }))).toEqual(['Com']);
  });

  it('criada desde', async () => {
    await add('Velha', { createdAt: day('2026-01-01') });
    await add('Nova', { createdAt: day('2026-12-01') });

    expect(names(await repo.find({ createdSince: day('2026-11-01') }))).toEqual(['Nova']);
  });

  it('terminadas no período (concluída ou em done, pela data da mudança)', async () => {
    const from = day('2026-12-01');
    const to = day('2026-12-08');
    await add('Na semana', { isConcluded: true, statusUpdatedAt: day('2026-12-03') });
    await add('Done na semana', { status: 'done', statusUpdatedAt: day('2026-12-07') });
    await add('Antes', { isConcluded: true, statusUpdatedAt: day('2026-11-30') });
    await add('No fim (fora)', { isConcluded: true, statusUpdatedAt: to });
    await add('Aberta na semana', { statusUpdatedAt: day('2026-12-03') });

    expect(names(await repo.find({ finishedBetween: { from, to } }))).toEqual([
      'Done na semana',
      'Na semana',
    ]);
  });

  it('vencidas até a data: abertas, ou concluídas depois do corte', async () => {
    const until = day('2026-12-05');
    const since = day('2026-12-01');
    await add('Aberta vencida', { deadline: day('2026-12-02') });
    await add('Concluída depois', {
      deadline: day('2026-12-02'),
      isConcluded: true,
      statusUpdatedAt: day('2026-12-03'),
    });
    await add('Concluída antes', {
      deadline: day('2026-11-02'),
      isConcluded: true,
      statusUpdatedAt: day('2026-11-03'),
    });
    await add('No futuro', { deadline: day('2026-12-20') });

    expect(names(await repo.find({ dueUntil: { until, openOrTouchedSince: since } }))).toEqual([
      'Aberta vencida',
      'Concluída depois',
    ]);
  });

  it('desafiadoras: abertas e difíceis ou longas', async () => {
    await add('Difícil', { difficult: 4 });
    await add('Longa', { pomodorosPlanned: 3 });
    await add('Fácil', { difficult: 1, pomodorosPlanned: 1 });
    await add('Difícil feita', { difficult: 5, isConcluded: true });

    expect(names(await repo.find({ challenging: { difficult: 3, pomodorosPlanned: 2 } }))).toEqual([
      'Difícil',
      'Longa',
    ]);
  });

  it('separa Quest de Upkeep; tarefa sem o campo é Quest', async () => {
    await add('Lavar louça', { kind: 'upkeep' });
    await add('Relatório', { kind: 'quest' });
    await add('Antiga');
    expect(names(await repo.find({ kind: 'upkeep' }))).toEqual(['Lavar louça']);
    expect(names(await repo.find({ kind: 'quest' })).sort()).toEqual(['Antiga', 'Relatório']);
  });

  it('ordena, inclusive com campo faltando, e limita', async () => {
    await add('Dois', { kanbanOrder: 2, priority: 1 });
    await add('Um', { kanbanOrder: 1, priority: 1 });
    await add('Três', { kanbanOrder: 3, priority: 5 });

    const byOrder = await repo.find({}, { sort: [['kanbanOrder', 1]] });
    expect(byOrder.map((t) => t.name)).toEqual(['Um', 'Dois', 'Três']);

    const top = await repo.find(
      {},
      {
        sort: [
          ['priority', -1],
          ['kanbanOrder', 1],
        ],
        limit: 2,
      },
    );
    expect(top.map((t) => t.name)).toEqual(['Três', 'Um']);

    const last = await repo.findOne({}, { sort: [['kanbanOrder', -1]] });
    expect(last?.name).toBe('Três');
  });

  it('update parcial: só o que veio muda; null apaga; campo desconhecido e legado são ignorados', async () => {
    const task = await add('Tarefa', { project: P1, description: 'antes', priority: 2 });

    const updated = await repo.update(task.id, {
      description: null,
      priority: 4,
      experience: 99,
      prize: 99,
      qualquer: 'x',
    } as never);

    expect(updated).toMatchObject({ name: 'Tarefa', project: P1, priority: 4 });
    expect(updated).not.toHaveProperty('description');
    expect(updated).not.toHaveProperty('experience');
    expect(await repo.findById(task.id)).toEqual(updated);
  });

  it('updateEach e updateMany', async () => {
    const a = await add('A', { project: P1 });
    const b = await add('B', { project: P1 });
    await add('C', { project: P2 });

    expect(
      await repo.updateEach([
        { id: a.id, patch: { kanbanOrder: 7 } },
        { id: b.id, patch: { kanbanOrder: 8 } },
      ]),
    ).toBe(2);
    expect((await repo.findById(b.id))?.kanbanOrder).toBe(8);

    expect(await repo.updateMany({ projectId: P1 }, { project: null })).toBe(2);
    expect(names(await repo.find({ projectId: null }))).toEqual(['A', 'B']);
  });

  it('createMany devolve as criadas', async () => {
    const result = await repo.createMany([
      { name: 'X', deadline: day('2026-12-10'), pomodorosPlanned: 1 },
      { name: 'Y', deadline: day('2026-12-10'), pomodorosPlanned: 1 },
    ] as TaskDraft[]);

    expect(result.error).toBeUndefined();
    expect(names(result.inserted)).toEqual(['X', 'Y']);
    expect(await repo.count()).toBe(2);
  });

  it('delete devolve o apagado; deleteMany apaga pelo filtro', async () => {
    const a = await add('A', { project: P1 });
    await add('B', { project: P1 });
    await add('C', { project: P2 });

    expect((await repo.delete(a.id))?.name).toBe('A');
    expect(await repo.delete(a.id)).toBeNull();
    expect(await repo.deleteMany({ projectId: P1 })).toBe(1);
    expect(names(await repo.find())).toEqual(['C']);
  });

  it('o apagado fica na lixeira por 30 dias e volta idêntico, com o mesmo id', async () => {
    const a = await add('A', {
      project: P1,
      checklist: [{ item: 'a', completed: true, order: 0 }],
    });
    await add('B', { project: P1 });
    await repo.deleteMany({ projectId: P1 });
    expect(await repo.count()).toBe(0);

    const trash = await repo.findTrash();
    expect(names(trash.map(({ task }) => task))).toEqual(['A', 'B']);
    expect(await repo.findTrash(new Date(Date.now() + 31 * 24 * 60 * 60 * 1000))).toEqual([]);

    expect(await repo.restoreFromTrash(a.id)).toEqual(a);
    expect(await repo.findById(a.id)).toEqual(a);
    expect(await repo.restoreFromTrash(a.id)).toBeNull();
    expect(await repo.restoreFromTrash('lixo')).toBeNull();
    expect(names((await repo.findTrash()).map(({ task }) => task))).toEqual(['B']);
  });

  it('as dependências guardadas acompanham a tarefa na lixeira', async () => {
    const a = await add('A');
    const link = { taskId: a.id, dependsOnTaskId: P1 };
    expect(await repo.keepTrashedLinks(a.id, [link])).toBe(false);
    await repo.delete(a.id);
    expect(await repo.keepTrashedLinks(a.id, [link])).toBe(true);
    expect((await repo.findTrash())[0].links).toEqual([link]);
  });

  it('updateMany e deleteMany sem filtro são recusados (mexeriam em todas as tarefas)', async () => {
    await add('A');
    await expect(repo.updateMany({}, { name: 'x' })).rejects.toThrow('sem filtro');
    await expect(repo.deleteMany({})).rejects.toThrow('sem filtro');
    expect(await repo.count()).toBe(1);
  });
});
