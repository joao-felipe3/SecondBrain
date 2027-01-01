import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Connection } from 'mongoose';
import * as request from 'supertest';

jest.setTimeout(120_000);

describe('Fase 12 Fatia 4 (AppModule + MongoMemoryServer)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  const prevEnv = { ...process.env };

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('cognitive-s4');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('../../src/app.module');
    const mod = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = mod.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    if (!['127.0.0.1', 'localhost'].includes(conn.host)) {
      await app.close();
      await mongo.stop();
      throw new Error(`Unsafe MongoDB host in test: ${conn.host}`);
    }
    http = request(app.getHttpServer());
  });

  beforeEach(async () => {
    if (!['127.0.0.1', 'localhost'].includes(conn.host)) {
      throw new Error(`Refusing to clear non-local DB host: ${conn.host}`);
    }
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
    process.env = prevEnv;
  });

  it('exercita Caixa de Descarga, WOOP + Regra Se-Então e Marco de Recomeço ponta a ponta', async () => {
    const userId = 'default-user';

    // 1. Caixa de Descarga: criar e converter em tarefa, nota e parking-lot
    const dumpTask = await http
      .post(`/cognitive/${userId}/brain-dump`)
      .send({ text: 'Criar checklist de deploy', source: 'manual' })
      .expect(201);
    const convTask = await http
      .post(`/cognitive/${userId}/brain-dump/${dumpTask.body._id}/convert`)
      .send({ target: 'task' })
      .expect(201);
    expect(convTask.body.target).toBe('task');
    expect(convTask.body.createdId).toBeTruthy();
    const routine = await conn.collection('projects').findOne({ kind: 'routine' });
    const converted = await conn.collection('tasks').findOne({ name: 'Criar checklist de deploy' });
    expect(routine?.name).toBe('Cotidiano');
    expect(String(converted?.project)).toBe(String(routine?._id));

    const dumpNote = await http
      .post(`/cognitive/${userId}/brain-dump`)
      .send({ text: 'Insight sobre foco matinal', source: 'focus-intrusion' })
      .expect(201);
    const convNote = await http
      .post(`/cognitive/${userId}/brain-dump/${dumpNote.body._id}/convert`)
      .send({ target: 'note' })
      .expect(201);
    expect(convNote.body.target).toBe('note');

    const dumpPark = await http
      .post(`/cognitive/${userId}/brain-dump`)
      .send({ text: 'Ideia para o próximo trimestre' })
      .expect(201);
    await http
      .post(`/cognitive/${userId}/brain-dump/${dumpPark.body._id}/convert`)
      .send({ target: 'parking-lot' })
      .expect(201);

    const parkedList = await http.get(`/cognitive/${userId}/brain-dump?status=archived`).expect(200);
    expect(parkedList.body.items).toHaveLength(1);
    expect(parkedList.body.counts.converted).toBe(2);
    expect(parkedList.body.counts.parkingLot).toBe(1);

    // 2. Template WOOP: gera via fallback local em test env e materializa Regra Se-Então
    const taskId = convTask.body.createdId;
    const woop = await http
      .post(`/cognitive/${userId}/woop/generate`)
      .send({ taskId, targetName: 'Criar checklist de deploy' })
      .expect(201);
    expect(woop.body.generationSource).toBe('local');
    expect(woop.body.planIf).toBeTruthy();

    const ruleRes = await http
      .post(`/cognitive/${userId}/woop/${woop.body._id}/create-rule`)
      .expect(201);
    expect(ruleRes.body.rule._id).toBeTruthy();
    expect(ruleRes.body.plan.linkedRuleId).toBe(String(ruleRes.body.rule._id));

    // 3. Marco de Recomeço: cria tarefa atrasada, arquiva e define 1 foco principal
    const staleRes = await http
      .post('/tasks')
      .send({
        userId,
        name: 'Pendência antiga',
        difficult: 2,
        pomodorosPlanned: 1,
        deadline: new Date(Date.now() - 10 * 86_400_000).toISOString(),
      })
      .expect(201);
    const staleId = staleRes.body._id ?? staleRes.body.id;

    const fsStatus = await http.get(`/cognitive/${userId}/fresh-start/status`).expect(200);
    expect(fsStatus.body.staleTasks.some((t: any) => t.id === staleId)).toBe(true);

    const applied = await http
      .post(`/cognitive/${userId}/fresh-start/apply`)
      .send({
        archiveTaskIds: [staleId],
        focusTaskIds: [taskId],
        enableGentleLoop: true,
        milestoneType: 'manual',
      })
      .expect(201);
    expect(applied.body.archivedCount).toBe(1);
    expect(applied.body.focusCount).toBe(1);
    expect(applied.body.gentleResetApplied).toBe(true);

    const dismissed = await http
      .post(`/cognitive/${userId}/fresh-start/dismiss`)
      .send({ milestoneType: 'manual' })
      .expect(201);
    expect(dismissed.body.status).toBe('dismissed');
  });

  it('não duplica o pensamento reenviado pelo celular e guarda a hora em que foi anotado', async () => {
    const url = '/cognitive/default-user/brain-dump';
    const body = {
      text: 'Ligar para o banco',
      clientId: 'cel-1',
      capturedAt: '2026-12-20T10:00:00.000Z',
    };
    const first = await http.post(url).send(body).expect(201);
    const again = await http.post(url).send(body).expect(201);
    expect(again.body._id).toBe(first.body._id);
    expect(first.body.createdAt).toBe(body.capturedAt);
    expect(await conn.collection('brain_dump_items').countDocuments({})).toBe(1);
    // sem o id do aparelho, textos iguais continuam sendo duas anotações
    await http.post(url).send({ text: 'Igual' }).expect(201);
    await http.post(url).send({ text: 'Igual' }).expect(201);
    await http
      .post(url)
      .send({ ...body, capturedAt: 'ontem' })
      .expect(400);
  });

  it('guarda inteiro um trecho compartilhado de até 2.000 caracteres', async () => {
    const url = '/cognitive/default-user/brain-dump';
    const text = `Um artigo\n${'a'.repeat(1990)}`;
    const saved = await http.post(url).send({ text }).expect(201);
    expect(saved.body.text).toBe(text);
    await http
      .post(url)
      .send({ text: `${text}a` })
      .expect(400);
  });
});
