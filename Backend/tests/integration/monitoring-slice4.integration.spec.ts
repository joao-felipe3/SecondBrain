/**
 * Integração ponta a ponta da Fase 11, Fatia 4:
 * Valida POST /monitoring/:userId/ema (sincronia com EnergyReaderService + gatilho low-checkin)
 * e GET /monitoring/:userId/ema/summary (abaixo e acima de 5 amostras).
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { EnergyReaderService } from '@src/gamification/services/energy-reader.service';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Monitoramento Fatia 4 ponta a ponta (Fase 11)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let energyReader: EnergyReaderService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('monitoring-s4');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue({ generateContent: jest.fn().mockResolvedValue('{}') })
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    energyReader = app.get(EnergyReaderService);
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
      .send({ monitoringEnabled: true, monitoringPaused: false, emaEnabled: true })
      .expect(200);
  });

  it('sincroniza energia, dispara regra low-checkin e libera correlações após 5 amostras', async () => {
    await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name: 'Acolher energia baixa',
        trigger: { type: 'low-checkin', maxRating: 2 },
        action: { type: 'gentle-nudge', message: 'Energia baixa: tente só 5 min leves.' },
        cooldownMinutes: 60,
      })
      .expect(201);

    // 1º check-in com energia baixa -> sincroniza EnergyReaderService e dispara low-checkin
    await http
      .post(`/monitoring/${USER}/ema`)
      .send({ answers: { energy: 2, anxiety: 4 }, tzOffsetMinutes: -180 })
      .expect(201);

    const energy = await energyReader.read(USER);
    expect(energy.level).toBe(25);

    const pending = await http.get(`/monitoring/${USER}/interventions`).expect(200);
    expect(pending.body).toHaveLength(1);
    expect(pending.body[0].triggerType).toBe('low-checkin');

    // Abaixo de 5 amostras: sufficientSample = false
    let summary = await http.get(`/monitoring/${USER}/ema/summary`).expect(200);
    expect(summary.body.sampleCount).toBe(1);
    expect(summary.body.sufficientSample).toBe(false);
    expect(summary.body.insights).toEqual([]);

    // Completa 5 amostras
    for (let i = 0; i < 4; i += 1) {
      await http
        .post(`/monitoring/${USER}/ema`)
        .send({ answers: { energy: 4, anxiety: 2 }, tzOffsetMinutes: -180 })
        .expect(201);
    }

    summary = await http.get(`/monitoring/${USER}/ema/summary`).expect(200);
    expect(summary.body.sampleCount).toBe(5);
    expect(summary.body.sufficientSample).toBe(true);
  });

  it('a energia baixa marcada na ficha também dispara a regra; a boa, não', async () => {
    // 40 é o limite que os planos antigos guardaram: numa escala de 1 a 5, valeria para qualquer resposta
    await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name: 'Acolher energia baixa',
        trigger: { type: 'low-checkin', maxRating: 2 },
        action: { type: 'gentle-nudge', message: 'Tente só 5 min leves.' },
      })
      .expect(201);
    await conn.collection('if_then_rules').updateMany({}, { $set: { 'trigger.maxRating': 40 } });
    const pending = async () =>
      (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body as unknown[];

    await http.post(`/character/${USER}/energy`).send({ level: 55 }).expect(201);
    await new Promise((done) => setTimeout(done, 300));
    expect(await pending()).toHaveLength(0);

    await http
      .post(`/character/${USER}/day-checkin`)
      .send({ sleep: 'bad', disposition: 'low' })
      .expect(201);
    for (let i = 0; i < 40 && !(await pending()).length; i += 1) {
      await new Promise((done) => setTimeout(done, 50));
    }
    expect(await pending()).toMatchObject([{ triggerType: 'low-checkin' }]);
  });
});
