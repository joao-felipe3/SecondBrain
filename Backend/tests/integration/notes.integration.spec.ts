/** Fase 17B, itens 6, 15, 18 e 19: as notas (ADR-039). Sobe o `AppModule` contra um MongoDB em memória. */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { ChronicleNotesService } from '@src/notes/chronicle-notes.service';
import type { NoteView, SavedNote } from '@src/notes/notes.service';
import { DEFAULT_USER_ID as U } from '@src/shared/user/default-user';

jest.setTimeout(120_000);

const ID = 'nota-de-teste';

describe('Notas', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('notes');
    process.env.GEMINI_API_KEY = 'test-key-not-used';
    delete process.env.REDIS_URL;
    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    for (const name of ['notes', 'chronicle_entries', 'brain_dump_items', 'life_areas']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const put = async (body: object, id = ID) => {
    const full = {
      title: '',
      body: 'Arrumar a mala',
      isPrivate: false,
      base: 0,
      editor: 'pc',
      at: '2026-12-20T12:00:00.000Z',
      ...body,
    };
    return (await http.put(`/notes/${id}`).send(full).expect(200)).body as SavedNote;
  };
  const list = async (path = '/notes') => (await http.get(path).expect(200)).body as NoteView[];

  it('cria, muda, apaga e restaura pela mesma rota, com a data de quem escreveu', async () => {
    const { note } = await put({ title: 'Viagem' });
    expect(note).toMatchObject({ id: ID, version: 1, createdAt: '2026-12-20T12:00:00.000Z' });

    await put({ title: 'Viagem', body: 'Mala pronta', base: 1, at: '2026-12-21T12:00:00.000Z' });
    expect(await list()).toEqual([
      expect.objectContaining({
        title: 'Viagem',
        body: 'Mala pronta',
        version: 2,
        createdAt: '2026-12-20T12:00:00.000Z',
        updatedAt: '2026-12-21T12:00:00.000Z',
      }),
    ]);

    await put({ title: 'Viagem', body: 'Mala pronta', base: 2, deleted: true });
    expect(await list()).toEqual([]);
    const [trashed] = await list('/notes/trash');
    expect(trashed).toMatchObject({ id: ID, body: 'Mala pronta' });
    expect(trashed.deletedAt).not.toBeNull();

    await put({ title: 'Viagem', body: 'Mala pronta', base: 3 });
    expect(await list()).toHaveLength(1);
    expect(await list('/notes/trash')).toEqual([]);
  });

  it('o mesmo pedido reenviado não muda nada, nem a data no futuro vale', async () => {
    const first = await put({ at: '2999-01-01T00:00:00.000Z' });
    expect(Date.parse(first.note.updatedAt)).toBeLessThanOrEqual(Date.now());
    expect(await put({ at: '2999-01-01T00:00:00.000Z' })).toEqual({ note: first.note, other: null });
    // a resposta se perdeu e a pessoa continuou escrevendo na mesma aba: não é outro aparelho
    const second = await put({ body: 'Arrumar a mala hoje' });
    expect(second).toMatchObject({ note: { version: 2 }, other: null });
    expect(await list()).toHaveLength(1);
  });

  it('mudada em dois aparelhos sem um ver o outro, as duas versões ficam', async () => {
    await put({ title: 'Compras', body: 'leite' });
    await put({ title: 'Compras', body: 'leite e pão', base: 1, editor: 'celular', isPrivate: true });
    const saved = await put({ title: 'Compras', body: 'leite e café', base: 1, editor: 'outra aba' });
    expect(saved).toMatchObject({
      // o "particular" marcado no celular não se perde
      note: { id: ID, body: 'leite e café', version: 3, isPrivate: true },
      other: { title: 'Compras (outra versão)', body: 'leite e pão', isPrivate: true },
    });
    expect((await list()).map(({ body }) => body).sort()).toEqual(['leite e café', 'leite e pão']);

    // apagar uma versão velha não leva junto o que foi escrito depois
    const kept = await put({ body: 'leite', base: 1, editor: 'terceira', deleted: true });
    expect(kept.note).toMatchObject({ body: 'leite e café', deletedAt: null });
    expect(await list()).toHaveLength(2);
    // e escrever numa que foi apagada em outro lugar a traz de volta
    await put({ title: 'Compras', body: 'leite e café', base: 3, deleted: true });
    await put({ title: 'Compras', body: 'só café', base: 3, editor: 'celular' });
    expect((await list()).map(({ body }) => body)).toContain('só café');
  });

  it('gravações ao mesmo tempo não se atropelam', async () => {
    await put({ body: 'base' });
    const texts = ['um', 'dois', 'três'];
    await Promise.all(texts.map((body) => put({ body, base: 1, editor: `aba ${body}` })));
    const bodies = (await list()).map(({ body }) => body);
    for (const text of texts) expect(bodies).toContain(text);
  });

  it('recusa id estranho, campo do banco no lugar do texto e nota de outra pessoa', async () => {
    await http.put('/notes/a').send({}).expect(400);
    await http
      .put(`/notes/${ID}`)
      .send({ title: { $ne: '' } })
      .expect(400);
    await put({});
    await conn.collection('notes').updateOne({}, { $set: { userId: 'outra-pessoa' } });
    expect(await list()).toEqual([]);
    await http
      .put(`/notes/${ID}`)
      .send({ title: '', body: 'x', isPrivate: false, base: 1, editor: 'pc', at: '2026-12-20' })
      .expect(404);
  });

  it('o pensamento da Descarga vira nota uma vez só, fora das Crônicas', async () => {
    const { body: dump } = await http
      .post(`/cognitive/${U}/brain-dump`)
      .send({ text: 'Trocar o óleo' })
      .expect(201);
    const convert = () =>
      http.post(`/cognitive/${U}/brain-dump/${dump._id}/convert`).send({ target: 'note' }).expect(201);
    const { body } = await convert();
    await convert();
    expect(await list()).toEqual([
      expect.objectContaining({ id: body.createdId, title: '', body: 'Trocar o óleo' }),
    ]);
    expect(await conn.collection('chronicle_entries').countDocuments()).toBe(0);
  });

  it('as notas antigas saem das Crônicas com texto, data e projeto; a conversa do Mestre fica', async () => {
    const old = new Types.ObjectId();
    const createdAt = new Date('2026-11-02T10:00:00Z');
    const entry = { userId: U, kind: 'mentor-note', generationSource: 'local', projectId: null };
    await conn.collection('chronicle_entries').insertMany([
      {
        ...entry,
        _id: old,
        title: 'Nota: Ligar para…',
        body: 'Ligar para o contador',
        projectId: 'p1',
        metadata: { brainDumpId: 'x' },
        createdAt,
      },
      { ...entry, title: 'Conversa', body: 'Conselho', metadata: {}, createdAt },
    ]);
    const mover = app.get(ChronicleNotesService);
    expect(await mover.move()).toBe(1);
    expect(await mover.move()).toBe(0);
    expect(await list()).toEqual([
      expect.objectContaining({
        id: String(old),
        body: 'Ligar para o contador',
        links: [{ kind: 'project', id: 'p1' }],
        createdAt: createdAt.toISOString(),
      }),
    ]);
    expect(await conn.collection('notes').findOne({})).toMatchObject({ projectId: 'p1' });
    const left = await conn.collection('chronicle_entries').find().toArray();
    expect(left.map(({ title }) => title as string)).toEqual(['Conversa']);
  });

  it('apagar a área deixa a nota sem área', async () => {
    const { body: areas } = await http.get('/life-areas').expect(200);
    const [{ id: areaId }] = areas as Array<{ id: string }>;
    await put({ areaId });
    expect((await list())[0].areaId).toBe(areaId);
    await http.delete(`/life-areas/${areaId}`).expect(200);
    expect((await list())[0].areaId).toBeNull();
  });

  it('a lixeira se esvazia sozinha em 30 dias, e só ela', async () => {
    const indexes = await conn.collection('notes').indexes();
    expect(indexes.find((index) => 'expireAfterSeconds' in index)).toMatchObject({
      key: { deletedAt: 1 },
      expireAfterSeconds: 30 * 86_400,
    });
    await put({});
    // o Mongo só apaga por data: sem data, a nota nunca vence
    expect((await conn.collection('notes').findOne({}))?.deletedAt).toBeNull();
  });
  it('guarda etiquetas e fixada, sem repetidas, e um app antigo não as apaga', async () => {
    const { note } = await put({ tags: ['  Casa ', 'casa', 'Ideias  soltas', ''], pinned: true });
    expect(note).toMatchObject({ tags: ['Casa', 'Ideias soltas'], pinned: true });

    // sem os campos, como manda o app de antes das etiquetas
    await put({ body: 'Mala pronta', base: 1 });
    expect(await list()).toEqual([
      expect.objectContaining({ body: 'Mala pronta', tags: ['Casa', 'Ideias soltas'], pinned: true }),
    ]);

    // mudar só a etiqueta já é uma gravação
    const { note: cleared } = await put({ body: 'Mala pronta', tags: [], pinned: false, base: 2 });
    expect(cleared).toMatchObject({ tags: [], pinned: false, version: 3 });
  });

  it('liga a nota a projeto, tarefa e nota, e um app antigo não tira as ligações', async () => {
    const project = { kind: 'project', id: 'p1' };
    const task = { kind: 'task', id: 't1' };
    const { note } = await put({
      links: [task, project, task, { kind: 'note', id: 'outra' }, { kind: 'note', id: ID }],
    });
    expect(note.links).toEqual([task, project, { kind: 'note', id: 'outra' }]);
    const stored = () => conn.collection('notes').findOne({});
    expect(await stored()).toMatchObject({ projectId: 'p1' });

    await put({ body: 'Mala pronta', base: 1 });
    expect((await list())[0].links).toHaveLength(3);

    // mudar só as ligações já é uma gravação, e repetir não é
    const body = 'Mala pronta';
    const { note: changed } = await put({ body, base: 2, links: [task] });
    expect(changed).toMatchObject({ links: [task], version: 3 });
    expect(await stored()).toMatchObject({ projectId: null });
    expect((await put({ body, base: 3, links: [task] })).note.version).toBe(3);
  });

  it('a nota de antes das ligações mostra o projeto dela, e ele sai quando a pessoa tira', async () => {
    await put({});
    await conn.collection('notes').updateOne({}, { $set: { projectId: 'p1' }, $unset: { links: '' } });
    expect((await list())[0].links).toEqual([{ kind: 'project', id: 'p1' }]);
    await put({ base: 1, links: [] });
    expect((await list())[0].links).toEqual([]);
  });

  it('recusa ligação de tipo desconhecido, sem id ou em excesso', async () => {
    const full = { title: '', body: 'x', isPrivate: false, base: 0, editor: 'pc' };
    const at = '2026-12-20T12:00:00.000Z';
    const many = Array.from({ length: 21 }, (_, i) => ({ kind: 'task', id: `t${i}` }));
    for (const links of [[{ kind: 'pessoa', id: 'x' }], [{ kind: 'task', id: { $ne: '' } }], many]) {
      await http
        .put(`/notes/${ID}`)
        .send({ ...full, at, links })
        .expect(400);
    }
  });

  it('recusa etiqueta demais ou comprida demais', async () => {
    const full = { title: '', body: 'x', isPrivate: false, base: 0, editor: 'pc' };
    const at = '2026-12-20T12:00:00.000Z';
    for (const tags of [Array.from({ length: 11 }, (_, i) => `t${i}`), ['x'.repeat(31)], [{}]]) {
      await http
        .put(`/notes/${ID}`)
        .send({ ...full, at, tags })
        .expect(400);
    }
  });
});
