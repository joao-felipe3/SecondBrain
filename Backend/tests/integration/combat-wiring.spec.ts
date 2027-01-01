/**
 * Ligações do combate (Fase 10). Sobe o `AppModule` inteiro contra um MongoDB em memória: pega o que os testes de
 * unidade não pegam (módulo que não sobe, rota que ninguém liga, habilidade sem efeito).
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getConnectionToken } from '@nestjs/mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { POMODORO_DAMAGE } from '@src/rpg/rules/rpg-generator.util';

jest.setTimeout(120_000);

const USER = 'default-user';
const settle = () => new Promise((r) => setTimeout(r, 400));

describe('Combate ligado de ponta a ponta (Fase 10)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('combat');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true }));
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
    await http.patch(`/settings/${USER}`).send({ penaltiesEnabled: true }).expect(200);
  });

  const state = () => conn.collection('character_state').findOne({ userId: USER });
  const setState = (patch: Record<string, unknown>) =>
    conn.collection('character_state').updateOne({ userId: USER }, { $set: patch }, { upsert: true });

  async function seedEnemy(extra: Record<string, unknown> = {}) {
    const taskId = String(new Types.ObjectId());
    await conn.collection('rpg_entities').insertOne({
      userId: USER,
      taskId,
      kind: 'encounter',
      narrativeTitle: 'Goblin de Teste',
      monsterType: 'goblin',
      monsterName: 'Goblin',
      maxHp: 1000,
      currentHp: 1000,
      status: 'active',
      gates: { minSessions: 0, minDrills: 0, minDurability: 0 },
      ...extra,
    });
    return taskId;
  }

  const hpOf = async (taskId: string) =>
    (await conn.collection('rpg_entities').findOne({ taskId }))?.currentHp as number;

  /** A derrota chega por evento, depois da resposta da rota: espera por ela em vez de contar com um tempo fixo. */
  async function hpOnceDefeated(taskId: string) {
    const limit = Date.now() + 10_000;
    while ((await hpOf(taskId)) !== 0 && Date.now() < limit)
      await new Promise((resolve) => setTimeout(resolve, 25));
    return hpOf(taskId);
  }

  /** Finge que o último tick foi há `seconds` (o servidor mede o tempo pelo relógio dele). */
  const rewind = (seconds: number) =>
    conn
      .collection('combat_sessions')
      .updateOne({ userId: USER }, { $set: { lastTickAt: new Date(Date.now() - seconds * 1000) } });

  const start = (taskId: string) => http.post(`/combat/start/${USER}`).send({ taskId }).expect(201);
  const act = (action: string, body: Record<string, unknown> = {}) =>
    http
      .post(`/combat/${action}/${USER}`)
      .send(body)
      .then((res) => {
        if (res.status !== 201)
          throw new Error(action + ' ' + res.status + ' ' + JSON.stringify(res.body));
        return res;
      });

  it('o primeiro acesso aceita pedir o estado e iniciar o combate ao mesmo tempo', async () => {
    await conn.collection('combat_sessions').deleteMany({});
    const answers = await Promise.all([
      http.get('/combat/state/default-user'),
      http.get('/combat/state/default-user'),
      http.get('/combat/state/default-user'),
    ]);
    expect(answers.map((answer) => answer.status)).toEqual([200, 200, 200]);
  });

  it('o foco tira vida do inimigo, e encerrar o pomodoro não o derrota', async () => {
    const taskId = await seedEnemy();
    await start(taskId);
    await rewind(30);
    await act('tick');
    const afterTick = await hpOf(taskId);
    expect(afterTick).toBeLessThan(1000);
    expect(afterTick).toBeGreaterThan(900);

    await act('finish', { completed: false });
    expect(await hpOf(taskId)).toBeGreaterThan(900);
    expect((await state())?.extra.combatActive).toBe(false);
  });

  it('nem o foco nem o crítico derrotam: só a tarefa concluída', async () => {
    const taskId = await seedEnemy({ currentHp: 5 });
    await start(taskId);
    await rewind(60);
    const { body } = await act('tick');
    expect([body.entity.currentHp, body.entity.status]).toEqual([1, 'active']);
    const strike = await http
      .post(`/combat/critical-strike/checklist/${USER}`)
      .send({ taskId, stepId: 'passo-1' })
      .expect(201);
    expect(strike.body).toMatchObject({ applied: true, currentHp: 1, defeated: false });
  });

  it('com a tarefa aberta, o inimigo caído se levanta e a vida acompanha os pomodoros planejados', async () => {
    const created = await http
      .post('/tasks')
      .send({
        userId: USER,
        name: 'Ler o capítulo',
        deadline: '2026-12-31T18:00:00.000Z',
        pomodorosPlanned: 2,
        difficult: 1,
      })
      .expect(201);
    const taskId = String(created.body._id);
    const enemies = conn.collection('rpg_entities');
    const put = (fields: Record<string, unknown>) =>
      enemies.updateOne(
        { userId: USER, taskId },
        {
          $set: {
            kind: 'encounter',
            narrativeTitle: 'Golem',
            monsterType: 'golem',
            monsterName: 'Golem',
            ...fields,
          },
        },
        { upsert: true },
      );

    await put({ maxHp: 110, currentHp: 0, status: 'defeated' });
    const full = (await start(taskId)).body.entity;
    // dois pomodoros inteiros não acabam com ele
    expect(full.maxHp).toBeGreaterThan(2 * POMODORO_DAMAGE);
    expect([full.currentHp, full.status]).toEqual([full.maxHp, 'active']);

    // um inimigo ferido de antes guarda a proporção
    await put({ maxHp: 100, currentHp: 50 });
    const hurt = (await start(taskId)).body.entity;
    expect([hurt.maxHp, hurt.currentHp]).toEqual([full.maxHp, full.maxHp / 2]);

    await http.patch(`/tasks/${taskId}/conclude`).expect(200);
    expect(await hpOnceDefeated(taskId)).toBe(0);
    expect((await start(taskId)).body.entity.status).toBe('defeated');
  });

  it('app fechado não vira dano: o tempo creditado de uma vez tem teto', async () => {
    const taskId = await seedEnemy();
    await start(taskId);
    await rewind(24 * 3600);
    await act('tick');
    expect(await hpOf(taskId)).toBeGreaterThanOrEqual(850);
  });

  it('a troca de classe fica travada durante o combate', async () => {
    await start(await seedEnemy());
    await http.post(`/character/${USER}/class`).send({ classId: 'mage' }).expect(409);
    await act('finish');
    await http.post(`/character/${USER}/class`).send({ classId: 'mage' }).expect(201);
  });

  it('interrupção custa Sanidade, pausa não, e o Escudo absorve a primeira do dia', async () => {
    await start(await seedEnemy());
    await act('interrupt', { reason: 'pause' });
    expect((await state())?.extra.sanity ?? 100).toBe(100);
    await act('resume');
    await act('interrupt', { reason: 'social' });
    expect((await state())?.extra.sanity).toBe(95);

    await setState({ 'extra.unlockedSkillIds': ['focus_interruption_shield'] });
    await act('resume');
    const shielded = await act('interrupt', { reason: 'social' });
    expect(shielded.body.state).not.toBe('INTERRUPTED');
    expect((await state())?.extra.sanity).toBe(95);
  });

  it('o Segundo Fôlego deixa o Escudo absorver duas interrupções no dia', async () => {
    await start(await seedEnemy());
    await setState({
      'extra.unlockedSkillIds': ['focus_interruption_shield', 'focus_second_wind'],
    });
    for (const uses of [1, 2]) {
      const shielded = await act('interrupt', { reason: 'social' });
      expect(shielded.body.state).not.toBe('INTERRUPTED');
      expect(shielded.body.shieldUses).toBe(uses);
      await act('resume');
    }
    const third = await act('interrupt', { reason: 'social' });
    expect(third.body.state).toBe('INTERRUPTED');
  });

  it('o Boss Gate fechado trava o dano do chefe', async () => {
    const taskId = await seedEnemy({
      kind: 'boss',
      gates: { minSessions: 2, minDrills: 0, minDurability: 0 },
    });
    const res = await start(taskId);
    expect(res.body.gate.locked).toBe(true);
    await rewind(30);
    await act('tick');
    expect(await hpOf(taskId)).toBe(1000);
  });

  it('Sanidade zerada com Roguelite ligado recua ao acampamento e avisa no snapshot', async () => {
    await http.patch(`/settings/${USER}`).send({ rogueliteEnabled: true }).expect(200);
    await start(await seedEnemy());
    await setState({ 'extra.sanity': 3 });
    await act('interrupt', { reason: 'social' });
    expect((await state())?.extra.sanity).toBe(70);
    const snapshot = await http.get(`/character/${USER}`).expect(200);
    expect(typeof snapshot.body.retreatAt).toBe('string');
  });
});
