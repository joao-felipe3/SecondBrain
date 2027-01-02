/**
 * Aventura (Fase 10, fatia 1). Sobe o `AppModule` inteiro contra um MongoDB em memória e percorre o ciclo pela API:
 * escolher a quest, terminar um foco, abrir o acampamento, decidir.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';
const TASK = '6b1f66eefb42439544e06d51';
const settle = () => new Promise((r) => setTimeout(r, 400));

describe('Aventura ligada de ponta a ponta', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('adventure');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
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
    await settle();
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
  });

  const view = async () => (await http.get(`/adventure/state/${USER}`).expect(200)).body;

  async function focus(taskId = TASK, completed = true) {
    const endedAt = new Date();
    await http
      .post(`/pomodoro/sessions/${USER}`)
      .send({
        kind: 'focus',
        taskId,
        plannedSeconds: 1500,
        actualSeconds: completed ? 1500 : 300,
        completed,
        startedAt: new Date(endedAt.getTime() - 1_500_000).toISOString(),
        endedAt: endedAt.toISOString(),
      })
      .expect(201);
    await settle();
  }

  const chooseQuest = () =>
    http.post(`/adventure/quest/${USER}`).send({ kind: 'gather', taskId: TASK }).expect(201);

  it('lê apenas regiões alcançadas e não cria uma campanha ao consultar', async () => {
    const endpoint = `/adventure/campaign-progress/${USER}`;
    const stored = () => conn.collection('adventure_states').findOne({ userId: USER });

    expect((await http.get(endpoint).expect(200)).body).toEqual({ regions: [], milestones: [] });
    expect(await stored()).toBeNull();

    await conn.collection('adventure_states').insertOne({
      userId: USER,
      version: 2,
      region: 'mines',
      focusDone: 0,
      herbs: 2,
      potions: 0,
      marks: ['sino', 'grolm-livre', 'nara'],
      bonds: { nara: 0, bram: 1 },
      pendingDecision: null,
      lampLit: false,
      endingId: null,
    });

    expect((await http.get(endpoint).expect(200)).body).toEqual({
      regions: [
        { id: 'forest', status: 'completed' },
        { id: 'mines', status: 'active' },
      ],
      milestones: ['orvalho-salva', 'grolm-livre', 'nara-de-volta'],
    });
  });

  it('sem quest, ou em outra tarefa, o foco não anda a história', async () => {
    await focus();
    await chooseQuest();
    await focus('6b1f66eefb42439544e06d99');
    await focus(TASK, false);

    expect(await view()).toMatchObject({ focusDone: 0, herbs: 2, camp: null });
  });

  it('depois de dias parado, o próximo foco da aventura abre com "O Retorno"', async () => {
    await chooseQuest();
    await focus();
    await conn
      .collection('adventure_states')
      .updateOne({ userId: USER }, { $set: { lastFocusAt: new Date(Date.now() - 3 * 86_400_000) } });
    // um foco fora da quest não apaga a ausência
    await focus('6b1f66eefb42439544e06d99');
    await focus();

    expect((await view()).camp.scene.lines[0].text).toContain('Você voltou.');
    await focus();
    expect(JSON.stringify((await view()).camp.scene)).not.toContain('Você voltou.');
  });

  it('um foco largado fica guardado até a mesma tarefa ser retomada', async () => {
    const stored = () => conn.collection('adventure_states').findOne({ userId: USER });
    await chooseQuest();
    await focus(TASK, false);
    expect((await stored())?.interruptedTask).toBe(TASK);
    await focus();
    expect((await stored())?.interruptedTask).toBeNull();
    expect((await stored())?.vigil).toMatchObject({ days: 1 });
  });

  it('um lugar fechado não recebe visita, e voltar à trilha é sempre possível', async () => {
    await view();
    await http.post(`/adventure/place/${USER}`).send({ placeId: 'fenda' }).expect(400);
    await conn.collection('adventure_states').updateOne({ userId: USER }, { $set: { region: 'swamp' } });
    await http.post(`/adventure/place/${USER}`).send({ placeId: 'fenda' }).expect(201);
    expect(await view()).toMatchObject({ outing: 'forest' });
    await http.post(`/adventure/place/${USER}`).send({}).expect(201);
    expect(await view()).toMatchObject({ outing: null });
  });

  it('o foco abre o acampamento, a decisão muda as ervas e não se repete', async () => {
    await chooseQuest();
    for (let i = 0; i < 3; i += 1) await focus();

    const camp = await view();
    expect(camp).toMatchObject({ focusDone: 3, length: 12, revealed: 0.25, herbCap: 6 });
    expect(camp.camp.scene.title).toBe('O batedor ferido');
    expect(camp.decision.options.map((o: { id: string }) => o.id)).toEqual(['help', 'keep']);

    const res = await http.post(`/adventure/decision/${USER}`).send({ optionId: 'help' }).expect(201);
    expect(res.body.herbs).toBe(camp.herbs - 2);
    expect(res.body.decision).toBeNull();
    expect(res.body.camp.outcome).toMatchObject({
      remembers: 'Tomé vai se lembrar disso.',
      decider: null,
    });
    expect(res.body.marks).toEqual(['tome']);

    await http.post(`/adventure/decision/${USER}`).send({ optionId: 'help' }).expect(400);
  });

  it('a mesma sessão não conta duas vezes', async () => {
    const { AdventureService } = await import('@src/adventure/services/adventure.service');
    const service = app.get(AdventureService);
    await chooseQuest();

    await expect(service.onFocusFinished(USER, { sessionId: 's1', taskId: TASK })).resolves.toBe(true);
    await expect(service.onFocusFinished(USER, { sessionId: 's1', taskId: TASK })).resolves.toBe(false);
    expect((await view()).focusDone).toBe(1);
  });

  it('a poção recupera Sanidade e só é gasta se servir', async () => {
    await view();
    await conn.collection('adventure_states').updateOne({ userId: USER }, { $set: { herbs: 6 } });
    await http.post(`/adventure/potion/${USER}/brew`).expect(201);
    await http.post(`/adventure/potion/${USER}/brew`).expect(201);
    await http.post(`/adventure/potion/${USER}/brew`).expect(400);

    await conn
      .collection('character_state')
      .updateOne({ userId: USER }, { $set: { 'extra.sanity': 50 } }, { upsert: true });
    const res = await http.post(`/adventure/potion/${USER}/drink`).expect(201);
    expect(res.body).toMatchObject({ restored: 20, potions: 1 });

    await conn
      .collection('character_state')
      .updateOne({ userId: USER }, { $set: { 'extra.sanity': 100 } });
    await http.post(`/adventure/potion/${USER}/drink`).expect(400);
    expect((await view()).potions).toBe(1);
  });

  it('o último foco conta o final na crônica, com a relíquia, uma vez só', async () => {
    await chooseQuest();
    await conn.collection('adventure_states').updateOne({ userId: USER }, { $set: { focusDone: 11 } });
    await focus();
    await focus();

    const entries = await conn.collection('chronicle_entries').find({ userId: USER }).toArray();
    const byKind = Object.fromEntries(entries.map((e) => [e.kind, e]));
    expect(entries).toHaveLength(2);
    expect(byKind.epilogue.title).toBe('Floresta do Sino Calado: Uma cadeira vazia');
    expect(byKind.epilogue.body).toContain('guarda no seu bolso, não no dele');
    expect(byKind.relic.title).toBe('Relíquia: A Meia Carta');
  });

  it('quem já estava na floresta antes da versão 2 termina nela', async () => {
    await chooseQuest();
    await conn.collection('adventure_states').updateOne(
      { userId: USER },
      {
        $set: { focusDone: 6, marks: ['atalho', 'nara'], herbs: 9 },
        $unset: { version: '', bonds: '' },
      },
    );
    expect(await view()).toMatchObject({ length: 8, herbCap: null, herbs: 9 });

    await focus();
    expect((await view()).camp.scene.title).toBe('Grolm, o líder goblin');
    await focus();
    expect(await view()).toMatchObject({ focusDone: 8, ending: { id: 'two-chairs' } });
  });

  it('campanha criada antes e nunca começada já sai na versão 2', async () => {
    await chooseQuest();
    await conn
      .collection('adventure_states')
      .updateOne({ userId: USER }, { $unset: { version: '', bonds: '' } });
    await focus();
    expect(await view()).toMatchObject({ length: 12, focusDone: 1, bonds: { nara: 0, bram: 1 } });
    const doc = await conn.collection('adventure_states').findOne({ userId: USER });
    expect(doc?.version).toBe(2);
  });

  it('terminada a floresta, a campanha segue para as minas com as marcas e os laços', async () => {
    await view();
    await http.post(`/adventure/travel/${USER}`).expect(400);
    await conn
      .collection('adventure_states')
      .updateOne(
        { userId: USER },
        { $set: { focusDone: 12, endingId: 'empty-chair', marks: ['fiapo'], herbs: 4 } },
      );
    expect((await view()).nextRegion).toBe('mines');

    const arrived = (await http.post(`/adventure/travel/${USER}`).expect(201)).body;
    expect(arrived).toMatchObject({
      region: 'mines',
      focusDone: 0,
      length: 22,
      stock: 0,
      stockCap: 8,
      herbs: 4,
    });
    expect(arrived.marks).toEqual(['fiapo']);
    expect(arrived.bonds.gloin).toBe(1);
    expect(arrived.ending).toBeNull();

    await http.post(`/adventure/quest/${USER}`).send({ kind: 'gather', taskId: TASK }).expect(201);
    await focus();
    const opened = await view();
    expect(opened.camp.scene.title).toBe('A bigorna no mapa');
    expect(opened.stock).toBeGreaterThanOrEqual(1);
  });

  it('guarda até onde a história do personagem querido foi contada, sem voltar atrás', async () => {
    const hear = (chapter: unknown) => http.post(`/adventure/partner-talk/${USER}`).send({ chapter });
    expect((await view()).partnerTalks).toBe(0);
    expect((await hear(2).expect(201)).body.partnerTalks).toBe(2);
    await hear(1).expect(201);
    for (const wrong of [0, 6, 1.5, 'x']) await hear(wrong).expect(400);
    expect((await view()).partnerTalks).toBe(2);
  });

  it('recusa quest com tipo inválido', async () => {
    await http.post(`/adventure/quest/${USER}`).send({ kind: 'sleep', taskId: TASK }).expect(400);
  });
});
