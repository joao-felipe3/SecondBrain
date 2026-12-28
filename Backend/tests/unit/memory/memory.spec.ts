import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose, { Connection, Model } from 'mongoose';
import { BrainDumpItem, BrainDumpItemSchema } from '@src/cognitive/schemas/brain-dump-item.schema';
import { MemoryListener } from '@src/memory/memory.listener';
import {
  MEMORY_VERSION,
  dumpDraft,
  mergeRankings,
  noteDraft,
  packVector,
  similarity,
  taskDraft,
} from '@src/memory/memory.rules';
import { MemoryItem, MemoryItemSchema, MemoryState, MemoryStateSchema } from '@src/memory/memory.schema';
import { MemoryService } from '@src/memory/memory.service';
import { Note, NoteSchema } from '@src/notes/note.schema';
import {
  BrainDumpChangedEvent,
  NoteChangedEvent,
  TaskCompletedEvent,
  TaskDeletedEvent,
} from '@src/shared/events';
import { BackgroundJob, BackgroundJobSchema } from '@src/shared/jobs/background-job.schema';
import { JobQueue } from '@src/shared/jobs/job-queue.service';
import type { TaskRecord } from '@src/tasks/domain/task.types';

const USER = 'default-user';
const at = new Date('2026-12-01T12:00:00Z');
const task = (id: string, extra: Partial<TaskRecord> = {}) =>
  ({
    id,
    _id: id,
    userId: USER,
    name: `Tarefa ${id}`,
    isConcluded: true,
    statusUpdatedAt: at,
    isRecurringInstance: false,
    ...extra,
  }) as TaskRecord;

/** Vetor de mentira: o assunto decide a direção, então textos do mesmo assunto ficam perto. */
const vectorOf = (text: string) => (/deploy|publicar|servidor/i.test(text) ? [1, 0] : [0, 1]);

describe('regras da memória', () => {
  it('só entra tarefa concluída que não se repete', () => {
    expect(taskDraft(task('1', { description: 'O certificado venceu' }))).toMatchObject({
      kind: 'task',
      text: 'O certificado venceu',
      at,
    });
    for (const extra of [
      { isConcluded: false },
      { isRecurringInstance: true },
      { parentRecurringId: 'x' },
      { kind: 'upkeep' as const },
    ]) {
      expect(taskDraft(task('1', extra))).toBeNull();
    }
  });

  it('a anotação que virou tarefa ou nota sai; as outras ficam', () => {
    const item = { _id: 'd1', text: 'Trocar o plano do celular', createdAt: at };
    expect(dumpDraft(item)).toMatchObject({ kind: 'dump', sourceId: 'd1' });
    expect(dumpDraft({ ...item, convertedToType: 'task' })).toBeNull();
    // a nota passa a responder por si (e, se virar particular, não fica aqui)
    expect(dumpDraft({ ...item, convertedToType: 'note' })).toBeNull();
    expect(dumpDraft({ ...item, convertedToType: 'parking-lot' })).not.toBeNull();
  });

  it('só entra nota que não é particular, não está na lixeira e tem conteúdo', () => {
    expect(
      noteDraft({
        _id: 'n1',
        title: 'Guia de deploy',
        body: 'Conferir certificado antes',
        tags: ['Infra', 'Site'],
        projectId: 'p1',
        isPrivate: false,
        updatedAt: at,
      }),
    ).toMatchObject({
      kind: 'note',
      sourceId: 'n1',
      title: 'Guia de deploy',
      text: 'Conferir certificado antes\nEtiquetas: Infra, Site',
      projectId: 'p1',
      at,
    });
    expect(
      noteDraft({
        _id: 'n2',
        title: '',
        body: '- [ ] Ligar para o contador\nLevar recibo',
        updatedAt: at,
      }),
    ).toMatchObject({ kind: 'note', title: 'Ligar para o contador' });
    for (const bad of [
      { _id: 'n3', title: 'Segredo', body: 'Senha do cofre', isPrivate: true, updatedAt: at },
      { _id: 'n4', title: 'Apagada', body: 'Texto', isPrivate: false, deletedAt: at, updatedAt: at },
      { _id: 'n5', title: '   ', body: '\n  ', isPrivate: false, updatedAt: at },
    ]) {
      expect(noteDraft(bad)).toBeNull();
    }
  });

  it('o vetor guardado volta igual e um tamanho diferente nunca casa', () => {
    expect(similarity([0.6, 0.8], packVector([0.6, 0.8]))).toBeCloseTo(1, 5);
    expect(similarity([1, 0, 0], packVector([1, 0]))).toBe(-1);
  });

  it('junta as listas: o que aparece nas duas vence, e o projeto e a data desempatam', () => {
    const row = (sourceId: string, projectId: string | null = null, when = at) => ({
      sourceId,
      title: sourceId,
      projectId,
      at: when,
    });
    const order = (lists: ReturnType<typeof row>[][], projectId?: string) =>
      mergeRankings(lists, { projectId, now: at, limit: 3 }).map(({ sourceId }) => sourceId);
    expect(order([[row('a'), row('b')], [row('b')]])[0]).toBe('b');
    expect(order([[row('a'), row('b', 'p1')]], 'p1')[0]).toBe('b');
    expect(order([[row('a', null, new Date('2024-01-01')), row('b')]])[0]).toBe('b');
  });
});

describe('MemoryService', () => {
  let server: MongoMemoryServer;
  let conn: Connection;
  let items: Model<MemoryItem>;
  let dumps: Model<BrainDumpItem>;
  let notes: Model<Note>;
  let queue: JobQueue;
  let memory: MemoryService;
  let listener: MemoryListener;
  let tasks: Map<string, TaskRecord>;
  let embedText: jest.Mock;

  /** Roda tudo o que está na fila, inclusive o que esperaria um minuto. */
  const drain = () => queue.runDue(() => new Date(Date.now() + 120_000));
  const kept = async () => (await items.find().lean()).map(({ sourceId }) => sourceId).sort();

  beforeAll(async () => {
    server = await MongoMemoryServer.create();
    conn = await mongoose.createConnection(server.getUri()).asPromise();
  });
  afterAll(async () => {
    await conn.close();
    await server.stop();
  });

  beforeEach(async () => {
    await conn.dropDatabase();
    conn.deleteModel(/.*/);
    items = conn.model(MemoryItem.name, MemoryItemSchema) as never;
    dumps = conn.model(BrainDumpItem.name, BrainDumpItemSchema) as never;
    notes = conn.model(Note.name, NoteSchema) as never;
    const jobs = conn.model(BackgroundJob.name, BackgroundJobSchema);
    const states = conn.model(MemoryState.name, MemoryStateSchema);
    await Promise.all([items.syncIndexes(), jobs.syncIndexes(), states.syncIndexes()]);
    queue = new JobQueue(jobs as never);
    tasks = new Map();
    embedText = jest.fn((text: string) => Promise.resolve(vectorOf(text)));
    memory = new MemoryService(
      items,
      states as never,
      dumps,
      notes,
      {
        findById: (id: string) => Promise.resolve(tasks.get(id) ?? null),
        find: () => Promise.resolve([...tasks.values()].filter(({ isConcluded }) => isConcluded)),
      } as never,
      { find: () => Promise.resolve([{ id: 'p1', name: 'Site' }]) } as never,
      queue,
      { embedText } as never,
    );
    memory.onModuleInit();
    listener = new MemoryListener(memory);
  });

  it('começa desligada: nada é guardado nem enviado, e mostra quanto custaria ligar', async () => {
    tasks.set('1', task('1'));
    await listener.onCompleted(new TaskCompletedEvent(tasks.get('1')));
    await drain();
    expect(await kept()).toEqual([]);
    expect(embedText).not.toHaveBeenCalled();
    expect(await memory.search(USER, 'Tarefa')).toEqual([]);
    const status = await memory.status(USER);
    expect(status).toMatchObject({ enabled: false, tasks: 0, estimate: { texts: 1 } });
    expect(status.estimate!.usd).toBeGreaterThan(0);
    expect(status.estimate!.usd).toBeLessThan(0.001);
  });

  it('ligar guarda o que já existe e prepara cada texto uma vez só', async () => {
    tasks.set('1', task('1'));
    tasks.set('2', task('2', { isConcluded: false }));
    const dump = await dumps.create({ userId: USER, text: 'Ideia solta', source: 'manual' });
    await notes.create([
      {
        _id: 'n1',
        userId: USER,
        title: 'Nota livre',
        body: 'Anotado no caderno',
        createdAt: at,
        updatedAt: at,
      },
      {
        _id: 'n-priv',
        userId: USER,
        title: 'Segredo',
        body: 'Nunca vai para a IA',
        isPrivate: true,
        createdAt: at,
        updatedAt: at,
      },
      {
        _id: 'n-trash',
        userId: USER,
        title: 'Lixeira',
        body: 'Apagada',
        deletedAt: at,
        createdAt: at,
        updatedAt: at,
      },
    ]);
    await memory.turn(USER, true);
    await drain();
    expect(await kept()).toEqual(['1', 'n1', String(dump._id)].sort());
    expect(await memory.status(USER)).toMatchObject({
      enabled: true,
      tasks: 1,
      dumps: 1,
      notes: 1,
      waiting: 0,
    });
    expect(embedText).toHaveBeenCalledTimes(3);

    await memory.sync(USER);
    await drain();
    expect(embedText).toHaveBeenCalledTimes(3);
  });

  it('prepara tudo mesmo com mais textos do que cabem numa vez', async () => {
    for (let i = 0; i < 45; i += 1) tasks.set(`${i}`, task(`${i}`));
    await memory.turn(USER, true);
    await drain();
    expect((await memory.status(USER)).waiting).toBe(0);
    expect(embedText).toHaveBeenCalledTimes(45);
  });

  it('acompanha a tarefa: texto novo é refeito, reabrir ou apagar tira', async () => {
    await memory.turn(USER, true);
    for (const id of ['1', '2']) {
      tasks.set(id, task(id));
      await listener.onCompleted(new TaskCompletedEvent(tasks.get(id)));
    }
    await drain();
    tasks.set('1', task('1', { description: 'Agora com detalhes' }));
    await memory.refresh(USER, 'task', '1');
    expect((await memory.status(USER)).waiting).toBe(1);
    // o minuto do preparo anterior já passou; a conferência pede outro
    await memory.prepare(USER);
    expect(embedText).toHaveBeenLastCalledWith(
      'title: Tarefa 1 | text: Agora com detalhes',
      expect.objectContaining({ dimensions: 768 }),
    );

    tasks.set('1', task('1', { isConcluded: false }));
    await memory.refresh(USER, 'task', '1');
    await listener.onDeleted(new TaskDeletedEvent('2'));
    expect(await kept()).toEqual([]);
  });

  it('a Descarga entra pelo aviso e, apagada, sai mesmo com a memória desligada', async () => {
    await memory.turn(USER, true);
    const { _id } = await dumps.create({ userId: USER, text: 'Ideia', source: 'manual' });
    await listener.onDump(new BrainDumpChangedEvent(USER, String(_id)));
    expect(await kept()).toEqual([String(_id)]);
    await memory.turn(USER, false);
    await listener.onDump(new BrainDumpChangedEvent(USER, String(_id), true));
    expect(await kept()).toEqual([]);
  });

  it('nota livre entra pelo aviso; particular ou apagada sai na hora e nunca vai ao Gemini', async () => {
    await memory.turn(USER, true);
    await notes.create({
      _id: 'n1',
      userId: USER,
      title: 'Checklist de deploy',
      body: 'Conferir servidor antes de publicar',
      createdAt: at,
      updatedAt: at,
    });
    await listener.onNote(new NoteChangedEvent(USER, 'n1', false));
    expect(await kept()).toEqual(['n1']);
    await drain();
    const [hit] = await memory.search(USER, 'como fazer deploy no servidor?');
    expect(hit).toMatchObject({ kind: 'note', sourceId: 'n1', title: 'Checklist de deploy' });

    // marcar como particular tira da memória mesmo com ela desligada
    await memory.turn(USER, false);
    await notes.updateOne({ _id: 'n1' }, { $set: { isPrivate: true } });
    await listener.onNote(new NoteChangedEvent(USER, 'n1', true));
    expect(await kept()).toEqual([]);

    // e se virar particular no banco entre entrar na fila e preparar, não vai ao Gemini
    embedText.mockClear();
    await memory.turn(USER, true);
    await notes.updateOne({ _id: 'n1' }, { $set: { isPrivate: false } });
    await listener.onNote(new NoteChangedEvent(USER, 'n1', false));
    expect(await kept()).toEqual(['n1']);
    await notes.updateOne({ _id: 'n1' }, { $set: { isPrivate: true } });
    await memory.prepare(USER);
    expect(embedText).not.toHaveBeenCalled();
    expect(await kept()).toEqual([]);
  });

  it('nota que virou particular sem aviso não aparece na busca e sai da memória', async () => {
    await notes.create({
      _id: 'n1',
      userId: USER,
      title: 'Deploy antigo',
      body: 'Publicar no servidor',
      createdAt: at,
      updatedAt: at,
    });
    await memory.turn(USER, true);
    await drain();
    await notes.updateOne({ _id: 'n1' }, { $set: { isPrivate: true } });
    expect(await memory.search(USER, 'deploy')).toEqual([]);
    expect(await kept()).toEqual([]);
  });

  it('acha pelo sentido, diz o projeto e, sem a IA, ainda acha pelas palavras', async () => {
    tasks.set(
      '1',
      task('1', { name: 'Publicar o site', description: 'Renovei o certificado', project: 'p1' }),
    );
    tasks.set('2', task('2', { name: 'Comprar pão' }));
    await memory.turn(USER, true);
    await drain();
    const [first] = await memory.search(USER, 'como resolvi o erro no deploy?');
    expect(first).toMatchObject({ kind: 'task', title: 'Publicar o site', project: 'Site' });

    embedText.mockRejectedValue(new Error('fora do ar'));
    const byWords = await memory.search(USER, 'certificado');
    expect(byWords.map(({ title }) => title)).toEqual(['Publicar o site']);
  });

  it('o que foi apagado sem aviso não chega na resposta', async () => {
    tasks.set('1', task('1'));
    await memory.turn(USER, true);
    await drain();
    tasks.clear();
    expect(await memory.search(USER, 'Tarefa 1')).toEqual([]);
    expect(await kept()).toEqual([]);
  });

  it('com um modelo novo, prepara tudo de novo e não mistura os vetores', async () => {
    tasks.set('1', task('1', { name: 'Publicar' }));
    await memory.turn(USER, true);
    await drain();
    await items.updateMany({}, { $set: { version: 'modelo-antigo' } });
    embedText.mockClear();
    expect(await memory.search(USER, 'deploy')).toEqual([]);
    expect(embedText).not.toHaveBeenCalled();
    await memory.prepare(USER);
    expect((await items.findOne().lean())?.version).toBe(MEMORY_VERSION);
    expect(await memory.search(USER, 'deploy')).toHaveLength(1);
  });

  it('um texto com problema não trava os outros; o serviço fora do ar tenta mais tarde', async () => {
    for (const id of ['1', '2', '3', '4', '5']) tasks.set(id, task(id));
    embedText.mockImplementation((text: string) =>
      text.includes('Tarefa 3') ? Promise.reject(new Error('recusado')) : Promise.resolve([1, 0]),
    );
    await memory.turn(USER, true);
    await drain();
    expect((await memory.status(USER)).waiting).toBe(1);

    await items.updateMany({}, { $set: { version: null } });
    embedText.mockReset().mockRejectedValue(new Error('fora do ar'));
    await expect(memory.prepare(USER)).rejects.toThrow('fora do ar');
    expect(embedText).toHaveBeenCalledTimes(3);
  });

  it('apagar desliga e limpa tudo, até o que estava sendo gravado', async () => {
    tasks.set('1', task('1'));
    await memory.turn(USER, true);
    const syncing = memory.sync(USER);
    const status = await memory.erase(USER);
    await syncing;
    await drain();
    expect(status).toMatchObject({ enabled: false, tasks: 0, dumps: 0, notes: 0 });
    expect(await kept()).toEqual([]);
    expect(tasks.size).toBe(1);
  });

  it('a resposta de apagar não conta o que uma gravação deixou no meio do caminho', async () => {
    tasks.set('1', task('1'));
    await memory.turn(USER, true);
    // a gravação entra entre apagar e contar
    jest.spyOn(items, 'deleteMany').mockImplementationOnce((async () => {
      await items.create({ userId: USER, kind: 'task', sourceId: '1', title: 'x', hash: 'x', at });
    }) as never);
    expect(await memory.erase(USER)).toMatchObject({ enabled: false, tasks: 0, waiting: 0 });
  });
});
