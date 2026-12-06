import { ConflictException } from '@nestjs/common';
import { Types } from 'mongoose';
import { WaveDetailingService } from '@src/projects/services/strategy/wave-detailing.service';
import { toTaskRecord } from '@src/tasks/domain/task-record.mapper';
import type { TaskRecord } from '@src/tasks/domain/task.types';

/** Tarefa como o repositório devolve (ids em texto, padrões do mapeador). */
const rec = (raw: Record<string, unknown>): TaskRecord => toTaskRecord({ name: 'Tarefa', ...raw });

const projectId = new Types.ObjectId().toString();
const oid = () => new Types.ObjectId();

const makeSlice = (over: any = {}) => ({
  _id: oid(),
  wbsNodeId: 'anki',
  wbsPath: 'Chinês > Anki básico',
  packageName: 'Anki básico',
  sliceIndex: 1,
  sliceCount: 4,
  goal: 'Decks dos capítulos 1 a 3',
  hours: 20,
  status: 'planned',
  taskIds: [],
  ...over,
});

const makeWave = (waveNumber: number, status: string, slices: any[] = []) => {
  const wave: any = {
    _id: oid(),
    waveNumber,
    status,
    startDate: new Date('2026-12-14T12:00:00Z'),
    endDate: new Date('2026-12-20T12:00:00Z'),
    slices,
    taskIds: [],
    markModified: jest.fn(),
    save: jest.fn().mockImplementation(() => Promise.resolve(wave)),
  };
  return wave;
};

describe('WaveDetailingService', () => {
  let service: WaveDetailingService;
  let waves: any[];
  let tasks: any[];
  let waveModel: any;
  let taskRepo: { find: jest.Mock; updateEach: jest.Mock; deleteMany: jest.Mock };
  let dependencyModel: any;
  let projectsService: any;
  let wbsService: any;

  beforeEach(() => {
    waves = [];
    tasks = [];
    waveModel = {
      find: jest.fn().mockImplementation(() => ({
        sort: () => ({ exec: () => Promise.resolve(waves) }),
        lean: () => ({ exec: () => Promise.resolve(waves) }),
      })),
      findOne: jest.fn().mockImplementation((q) => ({
        exec: () => Promise.resolve(waves.find((w) => String(w._id) === String(q._id)) ?? null),
      })),
    };
    // o filtro (projeto, onda, pacote) é do repositório; aqui ele devolve as tarefas do teste
    taskRepo = {
      find: jest.fn().mockImplementation(async () => tasks.map(rec)),
      updateEach: jest.fn().mockImplementation(async (changes: unknown[]) => changes.length),
      deleteMany: jest.fn().mockResolvedValue(0),
    };
    dependencyModel = { deleteMany: jest.fn().mockReturnValue({ exec: () => Promise.resolve({}) }) };
    projectsService = {
      findOne: jest.fn().mockResolvedValue({ _id: projectId, name: 'Chinês' }),
      recalculateProjectStats: jest.fn().mockResolvedValue(null),
    };
    wbsService = {
      getWBS: jest.fn().mockResolvedValue([
        {
          _id: 'root',
          name: 'Chinês',
          children: [
            {
              _id: 'anki',
              name: 'Anki básico',
              description: 'Memorização com Anki',
              estimatedHours: 80,
              children: [],
            },
          ],
        },
      ]),
      generateTasksForSingleLeaf: jest
        .fn()
        .mockResolvedValue({ tasks: [{ name: 'Criar deck do cap. 4' }], generatedHours: 2 }),
    };
    service = new WaveDetailingService(
      waveModel,
      taskRepo as never,
      projectsService,
      wbsService,
      dependencyModel,
    );
  });

  describe('horizonte', () => {
    it('onda ativa e a seguinte; sem ativa, a primeira não concluída', async () => {
      const w1 = makeWave(1, 'completed');
      const w2 = makeWave(2, 'planned');
      const w3 = makeWave(3, 'planned');
      const w4 = makeWave(4, 'planned');
      waves = [w1, w2, w3, w4];
      expect(await service.getHorizonWaveIds(projectId)).toEqual([String(w2._id), String(w3._id)]);

      w3.status = 'active';
      expect(await service.getHorizonWaveIds(projectId)).toEqual([String(w3._id), String(w4._id)]);
    });

    it('recusa detalhar onda fora do horizonte (409)', async () => {
      const far = makeWave(3, 'planned', [makeSlice()]);
      waves = [makeWave(1, 'active'), makeWave(2, 'planned'), far];
      await expect(service.getDetailItems(projectId, String(far._id))).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });

  describe('itens e nó-fatia', () => {
    it('só fatias planejadas; o nó tem as horas da fatia e o escopo + o que já foi coberto', async () => {
      const previous = makeSlice({ sliceIndex: 1, goal: 'Decks cap. 1-3', status: 'detailed' });
      const current = makeSlice({ sliceIndex: 2, goal: 'Decks cap. 4-6' });
      const w1 = makeWave(1, 'active', [previous, current]);
      waves = [w1];

      const items = await service.getDetailItems(projectId, String(w1._id));

      expect(items).toHaveLength(1);
      expect(items[0].sliceId).toBe(String(current._id));
      expect(items[0].node.estimatedHours).toBe(20);
      expect(items[0].node._id).toBe('anki');
      expect(items[0].node.description).toContain('Memorização com Anki');
      expect(items[0].node.description).toContain('Escopo desta fatia (2/4): Decks cap. 4-6');
      expect(items[0].node.description).toContain(
        'Já coberto nas fatias anteriores (não repetir): Decks cap. 1-3',
      );
    });
  });

  describe('generateSliceTasks', () => {
    it('gera com os títulos existentes do pacote como proibidos e marca onda/fatia nas tarefas', async () => {
      const slice = makeSlice({ sliceIndex: 2 });
      const w1 = makeWave(1, 'active', [slice]);
      waves = [w1];
      tasks = [{ name: 'Criar deck do cap. 1' }, { name: 'Revisar cap. 2' }];

      const res = await service.generateSliceTasks(projectId, String(w1._id), String(slice._id), {
        modelOverride: 'gemini-3.8-flash',
      });

      expect(taskRepo.find).toHaveBeenCalledWith({ projectId, parentWbsNodeId: 'anki' });
      const call = wbsService.generateTasksForSingleLeaf.mock.calls[0][0];
      expect(call.avoidTaskTitles).toEqual(['Criar deck do cap. 1', 'Revisar cap. 2']);
      expect(call.saveTasks).toBe(false);
      expect(call.preferences.modelOverride).toBe('gemini-3.8-flash');
      expect(call.leafNode.estimatedHours).toBe(20);
      expect(res.tasks[0]).toMatchObject({ waveId: String(w1._id), waveSliceId: String(slice._id) });
    });
  });

  describe('commitTasks', () => {
    it('vincula as tarefas salvas às fatias, marca como detalhadas e aplica re-baseline', async () => {
      const s1 = makeSlice();
      const s2 = makeSlice({ sliceIndex: 2 });
      const w1 = makeWave(1, 'active', [s1, s2]);
      waves = [w1];
      const t1 = oid();
      const t2 = oid();
      tasks = [
        { _id: t1, waveSliceId: String(s1._id) },
        { _id: t2, waveSliceId: String(s1._id) },
      ];

      const saved = await service.commitTasks(projectId, String(w1._id), [
        { sliceId: String(s1._id), hours: 23.3 },
      ]);

      expect(s1.status).toBe('detailed');
      expect(taskRepo.find).toHaveBeenCalledWith({ projectId, waveId: String(w1._id) });
      expect(s1.taskIds.map(String)).toEqual([String(t1), String(t2)]);
      expect(s1.hours).toBe(23.5);
      expect(s2.status).toBe('planned');
      expect(saved.taskIds.map(String)).toEqual([String(t1), String(t2)]);
      expect(w1.markModified).toHaveBeenCalledWith('slices');
    });
  });

  describe('prazos progressivos', () => {
    const NOW = new Date(2026, 11, 10, 9, 0); // antes da onda

    it('espalha os dias pela onda na ordem das fatias, não tudo no começo', async () => {
      const s1 = makeSlice();
      const s2 = makeSlice({ sliceIndex: 2 });
      const w1 = makeWave(1, 'active', [s1, s2]);
      const mk = (slice: any, n: number) => ({
        _id: oid(),
        waveSliceId: String(slice._id),
        pomodorosPlanned: n,
      });
      // criadas fora de ordem: a fatia 2 aparece primeiro na lista
      const a = mk(s2, 2);
      const b = mk(s1, 2);
      const c = mk(s1, 2);
      const d = mk(s2, 2);
      tasks = [a, b, c, d];

      await service.scheduleWaveTasks(projectId, w1, tasks.map(rec), NOW);

      const ops = taskRepo.updateEach.mock.calls[0][0];
      const dayById = new Map(
        ops.map((op: any) => [op.id, op.patch.deadline.toISOString().slice(0, 10)]),
      );
      const order = [b, c, a, d].map((t) => dayById.get(String(t._id)) as string);
      expect(order).toEqual([...order].sort());
      expect(new Set(order).size).toBeGreaterThan(1);
      expect(order[0] > '2026-12-13').toBe(true); // começa no começo da onda (14), não antes
      expect(order[3]).toBe('2026-12-20'); // a última fecha no fim da onda
    });

    it('tarefas concluídas não mudam de prazo', async () => {
      const w1 = makeWave(1, 'active', [makeSlice()]);
      const done = { _id: oid(), isConcluded: true, pomodorosPlanned: 2 };
      const open = { _id: oid(), pomodorosPlanned: 2 };
      const count = await service.scheduleWaveTasks(projectId, w1, [rec(done), rec(open)], NOW);
      expect(count).toBe(1);
      expect(taskRepo.updateEach.mock.calls[0][0][0].id).toBe(String(open._id));
    });

    it('commitTasks agenda as tarefas da onda', async () => {
      const s1 = makeSlice();
      const w1 = makeWave(1, 'active', [s1]);
      waves = [w1];
      tasks = [
        { _id: oid(), waveSliceId: String(s1._id), pomodorosPlanned: 1 },
        { _id: oid(), waveSliceId: String(s1._id), pomodorosPlanned: 1 },
      ];
      await service.commitTasks(projectId, String(w1._id), []);
      expect(taskRepo.updateEach).toHaveBeenCalledTimes(1);
    });
  });

  describe('regenerar a onda', () => {
    it('apaga só as tarefas que não andaram e devolve a fatia para planejada', async () => {
      const s1 = makeSlice({ status: 'detailed' });
      const s2 = makeSlice({ sliceIndex: 2, status: 'detailed' });
      const w1 = makeWave(1, 'active', [s1, s2]);
      waves = [w1];
      const fresh = oid();
      const started = oid();
      const done = oid();
      const freshToo = oid();
      s1.taskIds = [fresh, freshToo] as any;
      s2.taskIds = [started, done] as any;
      w1.taskIds = [fresh, freshToo, started, done];
      tasks = [
        { _id: fresh },
        { _id: freshToo },
        { _id: started, pomodorosDid: 2 },
        { _id: done, isConcluded: true },
      ];

      const res = await service.resetWaveDetailing(projectId, String(w1._id));

      expect(res).toMatchObject({ removed: 2, kept: 2 });
      expect(taskRepo.deleteMany).toHaveBeenCalledWith({ ids: [String(fresh), String(freshToo)] });
      expect(dependencyModel.deleteMany).toHaveBeenCalled();
      expect(s1.status).toBe('planned');
      expect(s1.taskIds).toEqual([]);
      expect(s2.status).toBe('detailed'); // ficou com tarefas feitas
      expect(w1.taskIds.map(String)).toEqual([String(started), String(done)]);
      expect(projectsService.recalculateProjectStats).toHaveBeenCalledWith(projectId);
    });

    it('sem nada para apagar, não mexe no banco de tarefas', async () => {
      const w1 = makeWave(1, 'active', [makeSlice()]);
      waves = [w1];
      tasks = [];
      const res = await service.resetWaveDetailing(projectId, String(w1._id));
      expect(res.removed).toBe(0);
      expect(taskRepo.deleteMany).not.toHaveBeenCalled();
    });

    it('recusa onda fora do horizonte', async () => {
      const far = makeWave(3, 'planned', [makeSlice()]);
      waves = [makeWave(1, 'active'), makeWave(2, 'planned'), far];
      await expect(service.resetWaveDetailing(projectId, String(far._id))).rejects.toBeInstanceOf(
        ConflictException,
      );
    });
  });
});
