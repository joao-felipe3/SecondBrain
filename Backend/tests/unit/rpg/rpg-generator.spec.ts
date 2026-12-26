import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Model } from 'mongoose';
import { classifyEntityKind } from '@src/rpg/rules/entity-kind.util';
import { generateProceduralEntity } from '@src/rpg/rules/rpg-generator.util';
import { RpgEntity, RpgEntitySchema } from '@src/rpg/schemas/rpg-entity.schema';
import { RealmLore, RealmLoreSchema } from '@src/rpg/schemas/realm-lore.schema';
import { RpgGenerationJob, RpgGenerationJobSchema } from '@src/rpg/schemas/rpg-generation-job.schema';
import { RpgQueueService } from '@src/rpg/services/rpg-queue.service';
import { BossGateService } from '@src/rpg/services/boss-gate.service';
import { RpgTaskListener } from '@src/rpg/listeners/rpg-task.listener';
import { TaskCreatedEvent } from '@src/shared/events';

jest.setTimeout(60_000);

let server: MongoMemoryServer;
let conn: Connection;
let entityModel: Model<RpgEntity>;
let realmModel: Model<RealmLore>;
let jobModel: Model<RpgGenerationJob>;

beforeAll(async () => {
  server = await MongoMemoryServer.create();
  conn = await mongoose.createConnection(server.getUri()).asPromise();
  entityModel = conn.model<RpgEntity>(RpgEntity.name, RpgEntitySchema);
  realmModel = conn.model<RealmLore>(RealmLore.name, RealmLoreSchema);
  jobModel = conn.model<RpgGenerationJob>(RpgGenerationJob.name, RpgGenerationJobSchema);
  await Promise.all([entityModel.syncIndexes(), realmModel.syncIndexes(), jobModel.syncIndexes()]);
});

afterAll(async () => {
  await conn.close();
  await server.stop();
});

beforeEach(async () => {
  await Promise.all([entityModel.deleteMany({}), realmModel.deleteMany({}), jobModel.deleteMany({})]);
});

describe('Gerador de Masmorras, Fila RPG e Boss Gates (Fase 10, Fatia 2)', () => {
  it('classifies Boss vs Encounter and generates deterministic procedural entities', () => {
    expect(classifyEntityKind({ difficult: 2 } as any)).toBe('encounter');
    expect(classifyEntityKind({ difficulty: 4 })).toBe('boss');
    expect(classifyEntityKind({ milestoneId: 'm1', difficulty: 1 })).toBe('boss');

    const a = generateProceduralEntity({
      taskId: 't1',
      name: 'Estudar gramática',
      difficulty: 2,
      pomodorosPlanned: 2,
    });
    const b = generateProceduralEntity({
      taskId: 't1',
      name: 'Estudar gramática',
      difficulty: 2,
      pomodorosPlanned: 2,
    });
    expect(a).toEqual(b);
    expect(a.kind).toBe('encounter');
  });

  it('ignores Upkeeps, enqueues Quests idempotently, and recovers running jobs on boot', async () => {
    const queue = new RpgQueueService(
      entityModel,
      realmModel,
      jobModel,
      { getSettings: jest.fn(async () => ({ rpgAiMaxPerDay: 0 })) } as any,
      { findById: jest.fn(), find: jest.fn() } as any,
    );
    const listener = new RpgTaskListener(queue, { find: jest.fn(async () => []) } as any);

    await listener.onTaskCreated(
      new TaskCreatedEvent({ _id: 'up1', name: 'Dormir cedo', kind: 'upkeep', pillar: 'sleep' }),
    );
    expect(await jobModel.countDocuments({})).toBe(0);

    const job1 = await queue.enqueue(
      'u1',
      { taskId: 'q1', name: 'Escrever capítulo', difficulty: 3, pomodorosPlanned: 2, projectId: 'p1' },
      { defer: true },
    );
    const job2 = await queue.enqueue(
      'u1',
      { taskId: 'q1', name: 'Escrever capítulo', difficulty: 3, pomodorosPlanned: 2, projectId: 'p1' },
      { defer: true },
    );
    expect(String(job1!._id)).toBe(String(job2!._id));

    await jobModel.updateOne({ _id: job1!._id }, { $set: { status: 'running' } });
    const statusAfterStart = async () => {
      await queue.onApplicationBootstrap();
      return (await jobModel.findById(job1!._id).lean())?.status;
    };
    // o trabalho pode estar andando no servidor de uso
    expect(await statusAfterStart()).toBe('running');
    process.env.BACKGROUND_WORK = 'true';
    expect(await statusAfterStart()).toBe('queued');
    delete process.env.BACKGROUND_WORK;
  });

  it('a tarefa comum criada à mão não vira chefe, mesmo marcada como sem vínculo com projeto', async () => {
    const queue = new RpgQueueService(
      entityModel,
      realmModel,
      jobModel,
      { getSettings: jest.fn(async () => ({ rpgAiMaxPerDay: 0 })) } as any,
      { findById: jest.fn(), find: jest.fn() } as any,
    );
    const listener = new RpgTaskListener(queue, { find: jest.fn(async () => []) } as any);

    await listener.onTaskCreated(
      new TaskCreatedEvent({ _id: 'q9', name: 'Ligar para o dentista', difficult: 1, rtmRisk: true }),
    );
    const job = await jobModel.findOne({ taskId: 'q9' });
    const entity = await queue.processJob(String(job!._id));

    expect(entity?.kind).toBe('encounter');
    expect(entity?.gates).toMatchObject({ minSessions: 0, minDrills: 0, minDurability: 0 });
  });

  it('validates AI JSON via PromptRegistry, retries invalid output with backoff, and supports replay', async () => {
    const gemini = {
      generateContent: jest
        .fn()
        .mockResolvedValueOnce('não é json')
        .mockResolvedValueOnce('ainda inválido')
        .mockResolvedValueOnce(
          JSON.stringify({
            narrativeTitle: 'O Cerco da Gramática Antiga',
            monsterName: 'Escriba Sombrio',
            monsterType: 'golem',
            flavorText: 'Domine os verbos antes do cair da noite.',
            realmName: 'Arquipélago das Línguas',
          }),
        ),
    };

    const queue = new RpgQueueService(
      entityModel,
      realmModel,
      jobModel,
      { getSettings: jest.fn(async () => ({ rpgAiMaxPerDay: 10 })) } as any,
      { findById: jest.fn(), find: jest.fn() } as any,
      gemini as any,
    );

    const job = await queue.enqueue(
      'u1',
      { taskId: 'q2', name: 'Praticar verbos', difficulty: 2, pomodorosPlanned: 2, projectId: 'p-lang' },
      { defer: true },
    );

    // 1ª tentativa falha no Zod (2 chamadas internas do generateValidated) -> volta para queued com backoff
    await queue.processJob(String(job!._id), new Date('2026-12-10T12:00:00.000Z'));
    const retried = await jobModel.findById(job!._id).lean();
    expect(retried?.status).toBe('queued');
    expect(retried?.attempts).toBe(1);

    // 2ª tentativa sucede e grava rawResponse, validatedEntity e realm_lore
    const entity = await queue.processJob(String(job!._id), new Date('2026-12-10T12:00:05.000Z'));
    expect(entity?.generationSource).toBe('ai');
    expect(entity?.narrativeTitle).toBe('O Cerco da Gramática Antiga');
    expect(typeof entity?.rawResponse).toBe('string');

    const realm = await realmModel.findOne({ userId: 'u1', projectId: 'p-lang' }).lean();
    expect(realm?.realmName).toBe('Arquipélago das Línguas');

    const replayed = await queue.replay('u1', 'q2');
    expect(replayed.narrativeTitle).toBe('O Cerco da Gramática Antiga');
  });

  it('uses procedural fallback when rpgAiMaxPerDay is 0', async () => {
    const gemini = { generateContent: jest.fn() };
    const queue = new RpgQueueService(
      entityModel,
      realmModel,
      jobModel,
      { getSettings: jest.fn(async () => ({ rpgAiMaxPerDay: 0 })) } as any,
      { findById: jest.fn(), find: jest.fn() } as any,
      gemini as any,
    );

    const job = await queue.enqueue(
      'u1',
      { taskId: 'q3', name: 'Revisar notas', difficulty: 4, pomodorosPlanned: 4 },
      { defer: true },
    );
    const entity = await queue.processJob(String(job!._id));
    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect(entity?.generationSource).toBe('procedural');
    expect(entity?.kind).toBe('boss');
    expect(entity?.gates.minSessions).toBeGreaterThan(0);
  });

  it('evaluates Boss Gates based on sessions, drills, and durability', async () => {
    const gate = new BossGateService(
      {
        list: jest.fn(async () => [
          { kind: 'focus', completed: true },
          { kind: 'sprint', completed: true },
        ]),
      } as any,
      { state: jest.fn(async () => ({ enabled: true, value: 35 })) } as any,
      { getSettings: jest.fn(async () => ({ durabilityEnabled: true })) } as any,
    );

    const locked = await gate.evaluate('u1', 'boss-1', {
      minSessions: 2,
      minDrills: 1,
      minDurability: 40,
    });
    expect(locked.unlocked).toBe(false);
    expect(locked.reasons).toHaveLength(2);

    const unlocked = await gate.evaluate('u1', 'boss-1', {
      minSessions: 1,
      minDrills: 1,
      minDurability: 30,
    });
    expect(unlocked.unlocked).toBe(true);
    expect(unlocked.reasons).toEqual([]);
  });
});
