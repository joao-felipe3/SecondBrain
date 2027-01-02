/**
 * As notas na Academia (Fase 18, itens 16 e 17): ligação com trilha e módulo, e cartões que saem da nota. Sobe o
 * `AppModule` inteiro contra um MongoDB em memória e usa só a API; a IA é trocada por uma resposta fixa.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
import { GeminiService } from '@src/ai/services/core/gemini.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

interface Card {
  id: string;
  front: string;
  source: string;
  noteId: string | null;
  moduleId: string | null;
}
interface Track {
  id: string;
  privacy: { useMyNotes: boolean };
  modules: { id: string; title: string }[];
}

describe('Notas na Academia', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let ai: jest.SpyInstance;
  let track: Track;
  let base: string;
  let [chapter, other] = ['', ''];

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('study-notes');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();
    ai = jest.spyOn(app.get(GeminiService, { strict: false }), 'generateContent');

    conn = app.get<Connection>(getConnectionToken());
    expect(['127.0.0.1', 'localhost']).toContain(conn.host);
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    ai.mockReset().mockResolvedValue(
      JSON.stringify({ cards: [{ front: 'O que é a premissa?', back: 'O ponto de partida.' }] }),
    );
    track = (await http.post('/academy/tracks').send({ title: 'Lógica', topic: 'Lógica' }).expect(201))
      .body as Track;
    base = `/academy/tracks/${track.id}`;
    for (const title of ['Capítulo 1', 'Capítulo 2']) {
      track = (await http.post(`${base}/modules`).send({ title }).expect(201)).body as Track;
    }
    [chapter, other] = track.modules.map(({ id }) => id);
  });

  const putNote = (id: string, extra: object = {}) =>
    http
      .put(`/notes/${id}`)
      .send({
        title: '',
        body: 'Premissa é o ponto de partida.',
        isPrivate: false,
        base: 0,
        editor: 'aba',
        at: new Date().toISOString(),
        ...extra,
      })
      .expect(200);
  const useNotes = () =>
    http
      .patch(base)
      .send({ privacy: { useMyNotes: true } })
      .expect(200);
  const draft = (noteId: string, extra: object = {}) =>
    http
      .post(`${base}/note-cards/draft`)
      .send({ noteId, text: 'Premissa é o ponto de partida.', ...extra });
  const saveCards = (noteId: string, cards: object[], moduleId: string | null = chapter) =>
    http.post(`${base}/note-cards`).send({ noteId, moduleId, cards });

  it('a nota aponta para a trilha e o módulo, e o módulo com nota fica ao replanejar', async () => {
    const links = [
      { kind: 'track', id: track.id },
      { kind: 'module', id: chapter },
    ];
    const saved = await putNote('nota-aberta', { links });
    expect((saved.body as { note: { links: object[] } }).note.links).toEqual(links);

    ai.mockRejectedValue(new Error('fora do ar'));
    const { body } = await http.post(`${base}/plan`).send({ preserveCompleted: true }).expect(201);
    const ids = (body as { track: Track }).track.modules.map(({ id }) => id);
    expect(ids).toContain(chapter);
    expect(ids).not.toContain(other);
  });

  it('o resumo das trilhas traz só os nomes e as chaves que a tela usa', async () => {
    await http.patch(`${base}/modules/${chapter}/notes`).send({ notes: 'segredo' }).expect(200);
    const { body } = await http.get('/academy/outline').expect(200);
    expect(body).toEqual([
      {
        id: track.id,
        title: 'Lógica',
        projectId: null,
        status: 'active',
        allowAi: true,
        useMyNotes: false,
        modules: [
          { id: chapter, title: 'Capítulo 1', status: 'pending' },
          { id: other, title: 'Capítulo 2', status: 'pending' },
        ],
      },
    ]);
  });

  it('a IA só lê a nota com a chave da trilha ligada, e nunca a particular', async () => {
    await putNote('nota-aberta');
    await putNote('nota-particular', { isPrivate: true });
    expect(track.privacy.useMyNotes).toBe(false);
    await draft('nota-aberta').expect(400);
    await useNotes();
    await draft('nota-particular').expect(400);
    await draft('nao-existe').expect(400);
    await http
      .patch(base)
      .send({ privacy: { allowAi: false } })
      .expect(200);
    await draft('nota-aberta').expect(400);
    expect(ai).not.toHaveBeenCalled();
  });

  it('a sugestão não guarda nada; o que a pessoa aceita entra na revisão com a origem', async () => {
    await putNote('nota-aberta');
    await useNotes();
    const { body } = await draft('nota-aberta', { moduleId: chapter }).expect(201);
    expect(body).toEqual({ cards: [{ front: 'O que é a premissa?', back: 'O ponto de partida.' }] });
    expect(ai.mock.calls[0][0]).toContain('Premissa é o ponto de partida.');
    expect((await http.get(`${base}/flashcards`).expect(200)).body).toEqual([]);

    const cards = [
      { front: 'O que é a premissa?', back: 'De onde se parte.', source: 'ai' },
      { front: 'E a conclusão?', back: 'Aonde se chega.', source: 'manual' },
    ];
    await saveCards('nota-aberta', cards).expect(201);
    const listed = (await http.get(`${base}/flashcards`).expect(200)).body as Card[];
    expect(listed.map(({ source, noteId, moduleId }) => ({ source, noteId, moduleId }))).toEqual(
      expect.arrayContaining([
        { source: 'ai', noteId: 'nota-aberta', moduleId: chapter },
        { source: 'manual', noteId: 'nota-aberta', moduleId: chapter },
      ]),
    );
    const queue = (await http.get(`${base}/review/queue`).expect(200)).body as { cards: Card[] };
    expect(queue.cards).toHaveLength(2);

    // repetir a sugestão não oferece o que já existe
    expect((await draft('nota-aberta', { moduleId: chapter }).expect(201)).body).toMatchObject({
      cards: [],
    });
    expect((await saveCards('nota-aberta', cards).expect(201)).body).toMatchObject({
      cards: [],
      skipped: 2,
    });
  });

  it('o cartão escrito a partir da nota particular fica fora do que a IA recebe', async () => {
    await useNotes();
    await putNote('nota-aberta');
    await putNote('nota-particular', { isPrivate: true });
    await saveCards('nota-aberta', [{ front: 'Da nota aberta?', back: 'x', source: 'manual' }]).expect(
      201,
    );
    await saveCards('nota-particular', [
      { front: 'Da nota particular?', back: 'x', source: 'manual' },
    ]).expect(201);

    await http.post(`${base}/modules/${chapter}/flashcards/generate`).send({}).expect(201);
    await draft('nota-aberta', { moduleId: chapter }).expect(201);
    expect(ai).toHaveBeenCalledTimes(2);
    for (const [prompt] of ai.mock.calls as [string][]) {
      expect(prompt).toContain('Da nota aberta?');
      expect(prompt).not.toContain('Da nota particular?');
    }

    // a nota passa a ser particular: os cartões dela também deixam de ir
    await putNote('nota-aberta', { base: 1, isPrivate: true });
    await http.post(`${base}/modules/${chapter}/flashcards/generate`).send({}).expect(201);
    expect((ai.mock.calls[2] as [string])[0]).not.toContain('Da nota aberta?');
  });

  it('sem resposta da IA, a prévia vem vazia e diz por quê', async () => {
    await putNote('nota-aberta');
    await useNotes();
    ai.mockRejectedValue(new Error('fora do ar'));
    const { body } = await draft('nota-aberta').expect(201);
    expect(body).toMatchObject({ cards: [], notice: expect.stringContaining('à mão') });
  });
});
