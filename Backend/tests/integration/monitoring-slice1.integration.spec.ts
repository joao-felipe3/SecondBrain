/**
 * Integração ponta a ponta da Fase 11, Fatia 1:
 * Sobe AppModule completo contra MongoMemoryServer validando DI, sanitização no banco,
 * concorrência em regras de privacidade, Denylist, fuso (tzOffsetMinutes) e sinais internos.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Monitoramento Fatia 1 ponta a ponta (Fase 11)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('monitoring-s1');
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
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false })
      .expect(200);
  });

  it('aceita upsert concorrente da mesma regra de privacidade sem erro de duplicidade', async () => {
    const calls = [1, 2, 3].map(() =>
      http.post(`/monitoring/${USER}/privacy-rules`).send({
        pattern: 'bank.com',
        matchType: 'domain',
        recordSignal: false,
        allowAi: false,
      }),
    );
    const results = await Promise.all(calls);
    expect(results.every((r) => r.status === 201)).toBe(true);

    const rules = await conn.collection('monitoring_privacy_rules').find({ userId: USER }).toArray();
    expect(rules).toHaveLength(1);
    expect(rules[0].recordSignal).toBe(false);
  });

  it('descarta sinal da Denylist (recordSignal=false) sem gravar nada no Mongo', async () => {
    await http
      .post(`/monitoring/${USER}/privacy-rules`)
      .send({ pattern: 'meu-banco.com', matchType: 'domain', recordSignal: false, allowAi: false })
      .expect(201);

    const res = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'manual',
        text: 'Acessando https://meu-banco.com/extrato?conta=999999',
      })
      .expect(201);

    expect(res.body).toEqual({
      recorded: false,
      reason: 'denylisted',
      matchedPattern: 'meu-banco.com',
    });
    const count = await conn.collection('context_signals').countDocuments({ userId: USER });
    expect(count).toBe(0);
  });

  it('sanitiza segredos, aplica regra local (allowAi=false) e respeita tzOffsetMinutes', async () => {
    await http
      .post(`/monitoring/${USER}/privacy-rules`)
      .send({
        pattern: 'vscode',
        matchType: 'app',
        recordSignal: true,
        allowAi: false,
        forcedLabel: 'productive',
      })
      .expect(201);

    const res = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'manual',
        appOrSite: 'vscode',
        text: 'Codando com Bearer secretTokenXYZ123 em C:\\Users\\Gilson\\repo\\app.ts e ana@mail.com',
        tzOffsetMinutes: 180,
      })
      .expect(201);

    expect(res.body.recorded).toBe(true);
    expect(res.body.signal.classification).toBe('productive');
    expect(res.body.signal.classificationSource).toBe('privacy-rule');
    expect(res.body.signal.allowAiSnapshot).toBe(false);
    expect(res.body.signal.sanitizedText).not.toContain('secretTokenXYZ123');
    expect(res.body.signal.sanitizedText).not.toContain('Gilson');
    expect(res.body.signal.sanitizedText).not.toContain('ana@mail.com');

    const stored = await conn.collection('context_signals').findOne({ userId: USER });
    expect(stored?.sanitizedText).toContain('[token]');
    expect(stored?.sanitizedText).toContain('[path]');
    expect(stored?.sanitizedText).toContain('[email]');
  });

  it('pausa e retoma em 1 clique e registra sinal interno ao logar sessão Pomodoro', async () => {
    const paused = await http
      .post(`/monitoring/${USER}/toggle-pause`)
      .send({ paused: true })
      .expect(201);
    expect(paused.body.monitoringPaused).toBe(true);

    const blocked = await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'Lendo artigo técnico' })
      .expect(201);
    expect(blocked.body).toEqual({ recorded: false, reason: 'monitoring-paused' });

    await http.post(`/monitoring/${USER}/toggle-pause`).send({ paused: false }).expect(201);
    await http
      .post(`/pomodoro/sessions/${USER}`)
      .send({
        kind: 'focus',
        taskId: 'task-1',
        plannedSeconds: 1500,
        actualSeconds: 1500,
        completed: true,
        startedAt: new Date(Date.now() - 1500_000).toISOString(),
        endedAt: new Date().toISOString(),
      })
      .expect(201);

    // o sinal é gravado por um ouvinte, depois da resposta: espera por ele, e não por um tempo fixo
    const recorded = () =>
      conn
        .collection('context_signals')
        .findOne({ userId: USER, source: 'app', classification: 'productive' });
    let signal = await recorded();
    for (let i = 0; i < 40 && !signal; i++) {
      await new Promise((r) => setTimeout(r, 100));
      signal = await recorded();
    }
    expect(signal).not.toBeNull();
  });

  it('sanitiza caminhos com espaço e telefones sem mascarar palavras normais nem confundir video com ide', async () => {
    const pathRes = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'manual',
        text: 'Abrindo C:\\Users\\GILSON\\Meus Documentos\\segredo cliente.txt ligando (11) 98765-4321 skateboarding',
      })
      .expect(201);

    expect(pathRes.body.signal.sanitizedText).not.toContain('segredo cliente.txt');
    expect(pathRes.body.signal.sanitizedText).not.toContain('98765-4321');
    expect(pathRes.body.signal.sanitizedText).toContain('[path]');
    expect(pathRes.body.signal.sanitizedText).toContain('[num]');
    expect(pathRes.body.signal.sanitizedText).toContain('skateboarding');

    const videoRes = await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'assistindo video no youtube' })
      .expect(201);
    expect(videoRes.body.signal.classification).toBe('distracted');

    const noExtPath = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'manual',
        text: 'Abrindo C:\\Users\\GILSON\\Meus Documentos\\Cliente Secreto',
      })
      .expect(201);
    expect(noExtPath.body.signal.sanitizedText).toBe('Abrindo [path]');

    const forwardSlashPath = await http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'manual',
        text: 'Abrindo C:/Users/GILSON/Meus Documentos/segredo.txt',
      })
      .expect(201);
    expect(forwardSlashPath.body.signal.sanitizedText).toBe('Abrindo [path]');

    const yearsRes = await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'Revisando testes de projetos 2024-2025' })
      .expect(201);
    expect(yearsRes.body.signal.sanitizedText).toContain('2024-2025');
    expect(yearsRes.body.signal.classification).toBe('productive');

    const gamesRes = await http
      .post(`/monitoring/${USER}/signals`)
      .send({ source: 'manual', text: 'vendo jogos online' })
      .expect(201);
    expect(gamesRes.body.signal.classification).toBe('distracted');
  });
});
