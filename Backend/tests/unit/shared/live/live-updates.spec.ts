import type { Request } from 'express';
import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { type Connection, type Model } from 'mongoose';
import { firstValueFrom, take, toArray } from 'rxjs';
import { CacheService } from '@src/shared/cache/cache.service';
import { ViewCache } from '@src/shared/cache/view-cache.service';
import { dataChanges, type DataChange } from '@src/shared/live/change-feed';
import { runWithRequestContext } from '@src/shared/live/request-context';
import { LiveUpdatesService, type ViewUpdatedMessage } from '@src/shared/live/live-updates.service';
import { HEARTBEAT_MS, LiveUpdatesController } from '@src/shared/live/live-updates.controller';
import { TaskSchema } from '@src/tasks/schemas/task.schema';
import { ProjectWaveSchema } from '@src/projects/schemas/project-wave.schema';

jest.setTimeout(60000);

describe('Avisos ao vivo (Onda C, item 8)', () => {
  let server: MongoMemoryServer;
  let conn: Connection;
  let tasks: Model<any>;
  let waves: Model<any>;
  let changes: DataChange[];
  let stop: () => void;

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    conn = await mongoose.createConnection(server.getUri()).asPromise();
    tasks = conn.model('Task', TaskSchema);
    waves = conn.model('ProjectWave', ProjectWaveSchema);
  });

  afterAll(async () => {
    await conn.close();
    await server.stop();
  });

  beforeEach(() => {
    changes = [];
    stop = dataChanges.subscribe((change) => changes.push(change));
  });

  afterEach(() => stop());

  describe('plugin das gravações', () => {
    const project = new mongoose.Types.ObjectId();

    it('avisa ao criar, mudar e apagar, com o projeto quando a gravação diz', async () => {
      const task = await tasks.create({ name: 'Ler', pomodorosPlanned: 1, project, userId: 'u1' });
      await tasks.updateOne({ _id: task._id }, { $set: { name: 'Ler mais' } });
      await tasks.deleteOne({ _id: task._id });

      expect(changes.map((c) => c.source)).toEqual(['task', 'task', 'task']);
      expect(changes[0]).toMatchObject({ projectId: project.toHexString(), userId: 'u1' });
      // por id não dá para saber o projeto: o aviso vai sem ele
      expect(changes[1].projectId).toBeUndefined();
    });

    it('gravação que não mexe em nada não avisa', async () => {
      const task = await tasks.create({ name: 'Igual', pomodorosPlanned: 1, project });
      changes = [];
      await tasks.updateOne({ _id: task._id }, { $set: { name: 'Igual' } });
      await tasks.deleteMany({ name: 'não existe' });
      expect(changes).toEqual([]);
    });

    it('leva a aba que gravou (x-client-id)', async () => {
      await runWithRequestContext({ clientId: 'aba-1' }, () =>
        waves.create({
          projectId: project,
          waveNumber: 1,
          name: 'Onda 1',
          startDate: new Date(),
          endDate: new Date(),
        }),
      );
      expect(changes.at(-1)).toMatchObject({ source: 'wave', origin: 'aba-1' });
    });

    it('avisa nas gravações em lote', async () => {
      await tasks.insertMany([
        { name: 'A', pomodorosPlanned: 1, project },
        { name: 'B', pomodorosPlanned: 1, project },
      ]);
      await tasks.bulkWrite([
        {
          updateOne: {
            filter: { name: 'A' },
            update: { $set: { name: 'A2' } },
          },
        },
      ]);
      expect(changes.map((c) => c.source)).toEqual(['task', 'task']);
      expect(changes[0].projectId).toBe(project.toHexString());
    });
  });

  describe('LiveUpdatesService', () => {
    let views: ViewCache;
    let live: LiveUpdatesService;

    beforeEach(() => {
      views = new ViewCache(new CacheService());
      live = new LiveUpdatesService(views);
      live.onModuleInit();
    });

    afterEach(() => live.onModuleDestroy());

    it('gravação de tarefa derruba na hora o cache do Gantt, não o da ficha', async () => {
      const gantt = jest.fn(async () => 'gantt');
      const character = jest.fn(async () => 'ficha');
      await views.getOrCompute('gantt:p1', ['view:gantt'], gantt);
      await views.getOrCompute('character:u1', ['view:character'], character);

      await tasks.create({ name: 'Nova', pomodorosPlanned: 1 });

      await views.getOrCompute('gantt:p1', ['view:gantt'], gantt);
      await views.getOrCompute('character:u1', ['view:character'], character);
      expect(gantt).toHaveBeenCalledTimes(2);
      expect(character).toHaveBeenCalledTimes(1);
    });

    it('junta as gravações do mesmo instante num aviso por visão', async () => {
      const received: ViewUpdatedMessage[] = [];
      const sub = live.updates.subscribe((m) => received.push(m));
      const project = new mongoose.Types.ObjectId();

      await runWithRequestContext({ clientId: 'aba-1' }, async () => {
        await tasks.create({ name: 'Um', pomodorosPlanned: 1, project });
        await tasks.create({ name: 'Dois', pomodorosPlanned: 1, project });
      });
      live.flush();
      sub.unsubscribe();

      expect(received.map((m) => m.view).sort()).toEqual(
        ['critical-path', 'gantt', 'pert', 'projects', 'tasks'].sort(),
      );
      expect(received[0]).toMatchObject({
        type: 'view.updated',
        projectId: project.toHexString(),
        origin: 'aba-1',
      });
    });

    it('origens diferentes no mesmo lote: o aviso vai sem origem (todas as abas buscam)', () => {
      const received: ViewUpdatedMessage[] = [];
      const sub = live.updates.subscribe((m) => received.push(m));
      live.onChange({ source: 'game', origin: 'aba-1' });
      live.onChange({ source: 'game', origin: 'aba-2' });
      live.flush();
      sub.unsubscribe();
      expect(received).toEqual([{ type: 'view.updated', view: 'character' }]);
    });

    it('manda o aviso sozinho depois de juntar', async () => {
      const next = firstValueFrom(live.updates);
      live.onChange({ source: 'pomodoro' });
      await expect(next).resolves.toEqual({ type: 'view.updated', view: 'pomodoro' });
    });

    it('o fluxo SSE começa com ready e só leva avisos do usuário ou sem dono', async () => {
      const controller = new LiveUpdatesController(live, {
        resolve: jest.fn(),
        resolveDevice: jest.fn(),
        resolveOutside: jest.fn(),
      });
      const request = { headers: {} } as Request;
      const firstThree = firstValueFrom(controller.stream('u1', request).pipe(take(3), toArray()));
      live.onChange({ source: 'game', userId: 'outro' });
      live.flush();
      live.onChange({ source: 'game', userId: 'u1' });
      live.flush();
      live.onChange({ source: 'pomodoro' });
      live.flush();
      expect((await firstThree).map((m) => m.data)).toEqual([
        { type: 'ready' },
        { type: 'view.updated', view: 'character', userId: 'u1' },
        { type: 'view.updated', view: 'pomodoro' },
      ]);
    });

    it('o fluxo termina quando a sessão acaba', async () => {
      jest.useFakeTimers();
      process.env.AUTH_REQUIRED = 'true';
      try {
        const resolve = jest.fn().mockResolvedValueOnce('u1').mockResolvedValue(null);
        const seen: unknown[] = [];
        let ended = false;
        new LiveUpdatesController(live, { resolve, resolveDevice: jest.fn(), resolveOutside: jest.fn() })
          .stream('u1', { headers: {} } as Request)
          .subscribe({ next: (m) => seen.push(m.data), complete: () => (ended = true) });
        await jest.advanceTimersByTimeAsync(HEARTBEAT_MS);
        expect(ended).toBe(false);
        await jest.advanceTimersByTimeAsync(HEARTBEAT_MS);
        expect(ended).toBe(true);
        expect(seen).toEqual([{ type: 'ready' }, { type: 'heartbeat' }]);
      } finally {
        delete process.env.AUTH_REQUIRED;
        jest.useRealTimers();
      }
    });
  });
});
