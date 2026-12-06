import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Types } from 'mongoose';
import { ProjectSchema } from '@src/projects/schemas/project.schema';
import { MongooseProjectRepository } from '@src/projects/repositories/mongoose-project.repository';
import type { ProjectRepository } from '@src/projects/repositories/project.repository';
import type { ProjectDraft } from '@src/projects/domain/project.types';
import { InMemoryProjectRepository } from '../../helpers/repositories';

/** Contrato do `ProjectRepository`: os mesmos cenários contra o Mongoose (banco em memória) e o falso dos testes. */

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

const implementations: Array<[string, () => Promise<ProjectRepository>]> = [
  [
    'Mongoose',
    async () => {
      const model = conn.models.Project ?? conn.model('Project', ProjectSchema);
      await model.deleteMany({});
      return new MongooseProjectRepository(model as never);
    },
  ],
  ['em memória', async () => new InMemoryProjectRepository()],
];

/** Projeto com todos os campos que o schema exige. */
const draft = (name: string, extra: Partial<ProjectDraft> = {}): ProjectDraft => ({
  name,
  description: 'd',
  color: '#000',
  startDate: new Date('2026-01-01T12:00:00Z'),
  deadline: new Date('2027-01-01T12:00:00Z'),
  plannedHours: 10,
  shortTermGoal: 's',
  midTermGoal: 'm',
  longTermGoal: 'l',
  status: 'active',
  ...extra,
});

describe.each(implementations)('ProjectRepository (%s)', (_label, build) => {
  let repo: ProjectRepository;

  beforeEach(async () => {
    repo = await build();
  });

  it('cria e lê de volta, sem os campos legados de recompensa', async () => {
    const created = await repo.create(draft('Chinês', { experience: 50, reward: 10 } as never));

    const found = await repo.findById(created.id);

    expect(found).toEqual(created);
    expect(found).toMatchObject({ _id: created.id, name: 'Chinês', tasks: [], userId: 'default-user' });
    expect(found).not.toHaveProperty('experience');
    expect(found).not.toHaveProperty('reward');
    expect(await repo.exists(created.id)).toBe(true);
    expect(await repo.exists(new Types.ObjectId().toHexString())).toBe(false);
    expect(await repo.findById('lixo')).toBeNull();
  });

  it('filtra por ids, tipo e nome', async () => {
    const a = await repo.create(draft('A'));
    await repo.create(draft('Cotidiano', { kind: 'routine' }));

    expect((await repo.find({ ids: [a.id, 'lixo'] })).map((p) => p.name)).toEqual(['A']);
    expect((await repo.findOne({ kind: 'routine' }))?.name).toBe('Cotidiano');
    expect((await repo.findOne({ name: 'A' }))?.id).toBe(a.id);
    expect(await repo.find({ ids: ['lixo'] })).toEqual([]);
  });

  it('findOrCreate cria só uma vez', async () => {
    const first = await repo.findOrCreate({ kind: 'routine' }, draft('Cotidiano', { kind: 'routine' }));
    const again = await repo.findOrCreate({ kind: 'routine' }, draft('Outro', { kind: 'routine' }));

    expect(again.id).toBe(first.id);
    expect(again.name).toBe('Cotidiano');
    expect(await repo.find({ kind: 'routine' })).toHaveLength(1);
  });

  it('update parcial: null apaga a marca do ciclo; o resto fica', async () => {
    const p = await repo.create(
      draft('P', { archivedByCycle: { cycleId: 'c1', previousStatus: 'active' } }),
    );

    const updated = await repo.update(p.id, { archivedByCycle: null, progressPercentage: 40 });

    expect(updated).toMatchObject({ name: 'P', progressPercentage: 40 });
    expect(updated?.archivedByCycle).toBeFalsy();
  });

  it('updateIfStatus só muda se a situação ainda for a esperada', async () => {
    const p = await repo.create(draft('P'));

    expect(await repo.updateIfStatus(p.id, 'paused', { status: 'archived' })).toBe(false);
    expect(await repo.updateIfStatus(p.id, 'active', { status: 'archived' })).toBe(true);
    expect((await repo.findById(p.id))?.status).toBe('archived');
  });

  it('addHoursWorked soma sem perder escritas simultâneas e nunca fica abaixo de zero', async () => {
    const p = await repo.create(draft('P'));

    await Promise.all(Array.from({ length: 10 }, () => repo.addHoursWorked(p.id, 0.5)));
    expect((await repo.findById(p.id))?.totalHoursWorked).toBe(5);

    expect((await repo.addHoursWorked(p.id, -8))?.totalHoursWorked).toBe(0);
    expect(await repo.addHoursWorked(new Types.ObjectId().toHexString(), 1)).toBeNull();
  });

  it('vincula e desvincula tarefas sem repetir', async () => {
    const p = await repo.create(draft('P'));
    const t1 = new Types.ObjectId().toHexString();

    await repo.linkTask(p.id, t1);
    await repo.linkTask(p.id, t1);
    expect((await repo.findById(p.id))?.tasks).toEqual([t1]);

    await repo.unlinkTask(p.id, t1);
    expect((await repo.findById(p.id))?.tasks).toEqual([]);
  });

  it('meta do ano troca a do mesmo ano; null apaga', async () => {
    const p = await repo.create(draft('P'));

    await repo.setYearlyGoal(p.id, 2027, 'HSK 2');
    await repo.setYearlyGoal(p.id, 2028, 'HSK 3');
    await repo.setYearlyGoal(p.id, 2027, 'HSK 2 de novo');
    expect((await repo.findById(p.id))?.yearlyGoals).toEqual([
      { year: 2028, goal: 'HSK 3' },
      { year: 2027, goal: 'HSK 2 de novo' },
    ]);

    await repo.setYearlyGoal(p.id, 2028, null);
    expect((await repo.findById(p.id))?.yearlyGoals).toEqual([{ year: 2027, goal: 'HSK 2 de novo' }]);
  });

  it('delete diz se apagou', async () => {
    const p = await repo.create(draft('P'));
    expect(await repo.delete(p.id)).toBe(true);
    expect(await repo.delete(p.id)).toBe(false);
    expect(await repo.delete('lixo')).toBe(false);
  });
});
