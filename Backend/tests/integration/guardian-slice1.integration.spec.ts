/**
 * Integração da Fase 13, Fatia 1: fontes e cotas no backend, sinais só com categoria, duração e horário,
 * regras de dopamina, interrupção no Bloco Maker e regra escrita com as próprias palavras.
 */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';

jest.setTimeout(120_000);

const USER = 'default-user';

describe('Guardião do OS, Fatia 1 ponta a ponta (Fase 13)', () => {
  const gemini = { generateContent: jest.fn() };
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('guardian-s1');
    process.env.GEMINI_API_KEY = process.env.GEMINI_API_KEY || 'test-key-not-used';
    delete process.env.REDIS_URL;

    const { AppModule } = await import('@src/app.module');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(GeminiExecutorService)
      .useValue(gemini)
      .compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));
    await app.init();

    conn = app.get<Connection>(getConnectionToken());
    http = request(app.getHttpServer());
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  beforeEach(async () => {
    gemini.generateContent.mockReset().mockResolvedValue('{}');
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false, monitoringAiMaxPerDay: 20 })
      .expect(200);
    // sem isto, os testes dependeriam da hora em que rodam
    await http
      .patch(`/monitoring/${USER}/guardian`)
      .send({ schedule: { mode: 'always' } })
      .expect(200);
  });

  const signal = (extra: Record<string, unknown> = {}) =>
    http.post(`/monitoring/${USER}/signals`).send({
      source: 'os-guardian',
      dopamineCategory: 'social',
      durationSeconds: 300,
      tzOffsetMinutes: 180,
      ...extra,
    });
  const rule = (body: Record<string, unknown>) =>
    http.post(`/monitoring/${USER}/if-then-rules`).send({ name: 'Regra', cooldownMinutes: 5, ...body });
  const interventions = async () =>
    (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body as unknown[];
  const configure = (body: Record<string, unknown>) =>
    http.patch(`/monitoring/${USER}/guardian`).send(body);

  it('fontes e cotas: vêm com padrões, e mudar uma categoria não mexe nas outras', async () => {
    const before = await http.get(`/monitoring/${USER}/guardian`).expect(200);
    expect(before.body.shareDetails).toBe(false);
    expect(before.body.categories).toHaveLength(5);

    const sources = [{ matchType: 'app', pattern: 'Steam.exe' }];
    const after = await configure({
      categories: [{ id: 'games', dailyQuotaMinutes: 30, sources }],
    }).expect(200);
    const read = await http.get(`/monitoring/${USER}/guardian`).expect(200);
    expect(read.body).toEqual(after.body);
    const byId = (body: { categories: Array<{ id: string }> }, id: string) =>
      body.categories.find((c) => c.id === id);
    expect(byId(read.body, 'games')).toEqual({
      id: 'games',
      enabled: true,
      dailyQuotaMinutes: 30,
      sources: [{ matchType: 'app', pattern: 'steam.exe' }],
    });
    expect(byId(read.body, 'social')).toEqual(byId(before.body, 'social'));

    const cleared = await configure({
      categories: [{ id: 'games', dailyQuotaMinutes: null }],
    }).expect(200);
    expect(byId(cleared.body, 'games')).toMatchObject({ dailyQuotaMinutes: null });
    await configure({ categories: [{ id: 'games', dailyQuotaMinutes: 1 }] }).expect(400);
  });

  it('privacidade: URL e título não são gravados, e o domínio só com opt-in', async () => {
    const leak = {
      text: 'Conversa com Ana - Instagram',
      appOrSite: 'https://instagram.com/direct/ana?t=1',
    };
    await signal(leak).expect(201);
    const stored = await conn.collection('context_signals').findOne({ userId: USER });
    expect(JSON.stringify(stored)).not.toMatch(/\bana\b|instagram|direct/i);
    expect(stored).toMatchObject({ dopamineCategory: 'social', durationSeconds: 300 });

    await configure({ shareDetails: true }).expect(200);
    const shared = await signal(leak).expect(201);
    expect(shared.body.signal.appOrSite).toBe('instagram.com');
    expect(JSON.stringify(shared.body)).not.toMatch(/direct|Conversa/);
    expect(gemini.generateContent).not.toHaveBeenCalled();
  });

  it('exige categoria e duração, recusa o futuro e não conta o mesmo sinal duas vezes', async () => {
    await signal({ dopamineCategory: undefined }).expect(400);
    await signal({ durationSeconds: undefined }).expect(400);
    await signal({ occurredAt: new Date(Date.now() + 3_600_000).toISOString() }).expect(400);

    await signal({ clientEventId: 'evt-1' }).expect(201);
    const again = await signal({ clientEventId: 'evt-1' }).expect(201);
    expect(again.body).toEqual({ recorded: false, reason: 'duplicate' });
    expect(await conn.collection('context_signals').countDocuments({ userId: USER })).toBe(1);
  });

  it('categoria desligada e monitoramento pausado não gravam nada', async () => {
    await configure({ categories: [{ id: 'social', enabled: false }] }).expect(200);
    expect((await signal().expect(201)).body.reason).toBe('category-disabled');
    await http.post(`/monitoring/${USER}/toggle-pause`).send({ paused: true }).expect(201);
    const paused = await signal({ dopamineCategory: 'news' }).expect(201);
    expect(paused.body.reason).toBe('monitoring-paused');
    expect(await conn.collection('context_signals').countDocuments({ userId: USER })).toBe(0);
  });

  it('a regra de fonte vale só para a categoria dela e sai em nome do Guardião', async () => {
    await rule({
      trigger: { type: 'dopamine-source', category: 'social' },
      action: { type: 'gentle-nudge', message: 'Ler 1 página' },
    }).expect(201);
    await signal({ dopamineCategory: 'news' }).expect(201);
    expect(await interventions()).toHaveLength(0);
    await signal().expect(201);
    expect(await interventions()).toMatchObject([
      { origin: 'os-guardian', triggerType: 'dopamine-source', actionType: 'gentle-nudge' },
    ]);
  });

  it('sinal atrasado conta no dia, mas não gera aviso', async () => {
    await rule({
      trigger: { type: 'dopamine-source' },
      action: { type: 'gentle-nudge', message: 'Ler 1 página' },
    }).expect(201);
    const old = await signal({ occurredAt: new Date(Date.now() - 3 * 3_600_000).toISOString() });
    expect(old.body.recorded).toBe(true);
    expect(await interventions()).toHaveLength(0);
  });

  it('a regra de cota avisa uma vez, na passagem do limite', async () => {
    await configure({ categories: [{ id: 'social', dailyQuotaMinutes: 10 }] }).expect(200);
    await rule({
      trigger: { type: 'dopamine-quota', category: 'social', quotaPercent: 80 },
      action: { type: 'gentle-nudge', message: 'Quase na cota de hoje.' },
    }).expect(201);
    const logs = conn.collection('intervention_logs');
    const fired = () => logs.countDocuments({ triggerType: 'dopamine-quota' });
    // o mesmo horário nos três: eles caem no mesmo dia local
    const occurredAt = new Date(Date.now() - 300_000).toISOString();

    await signal({ occurredAt, durationSeconds: 240 }).expect(201);
    expect(await fired()).toBe(0);
    await signal({ occurredAt, durationSeconds: 270 }).expect(201);
    expect(await fired()).toBe(1);
    await logs.deleteMany({});
    await conn.collection('if_then_rules').updateMany({}, { $set: { lastTriggeredAt: null } });
    await signal({ occurredAt, durationSeconds: 60 }).expect(201);
    expect(await fired()).toBe(0);
  });

  it('visita longa em partes soma na cota, mas é uma distração só', async () => {
    await configure({ categories: [{ id: 'social', dailyQuotaMinutes: 10 }] }).expect(200);
    await rule({
      trigger: { type: 'dopamine-quota' },
      action: { type: 'gentle-nudge', message: 'Quase na cota.' },
    }).expect(201);
    await signal({ durationSeconds: 300 }).expect(201);
    await signal({ durationSeconds: 300, continuation: true }).expect(201);

    const triggers = ((await interventions()) as Array<{ triggerType: string }>).map(
      (i) => i.triggerType,
    );
    expect(triggers).toEqual(['dopamine-quota']);
  });

  it('a sincronização traz só as regras de dopamina ativas e avisa quando está pausado', async () => {
    const action = { type: 'show-intention', message: 'Ler 1 página' };
    await rule({ name: 'Ativa', trigger: { type: 'dopamine-source' }, action }).expect(201);
    await rule({
      name: 'Desligada',
      trigger: { type: 'dopamine-source' },
      action,
      enabled: false,
    }).expect(201);
    await rule({
      name: 'Do app',
      trigger: { type: 'low-checkin' },
      action: { type: 'gentle-nudge', message: 'Calma' },
    }).expect(201);

    const privacy = (body: Record<string, unknown>) =>
      http.post(`/monitoring/${USER}/privacy-rules`).send(body).expect(201);
    await privacy({ pattern: 'banco', recordSignal: false });
    await privacy({ pattern: 'obs64.exe', matchType: 'app', forcedLabel: 'productive' });
    await privacy({ pattern: 'comum' });

    const sync = await http.get(`/monitoring/${USER}/guardian/sync`).expect(200);
    expect(sync.body.ignored).toHaveLength(2);
    expect(sync.body.ignored).toEqual(
      expect.arrayContaining([
        { matchType: 'keyword', pattern: 'banco' },
        { matchType: 'app', pattern: 'obs64.exe' },
      ]),
    );
    expect(sync.body.active).toBe(true);
    expect(sync.body.categories).toHaveLength(5);
    expect(sync.body.rules).toHaveLength(1);
    expect(sync.body.rules[0]).toMatchObject({ name: 'Ativa', action });

    await http.post(`/monitoring/${USER}/toggle-pause`).send({ paused: true }).expect(201);
    const paused = await http.get(`/monitoring/${USER}/guardian/sync`).expect(200);
    expect(paused.body.active).toBe(false);
  });

  it('bloqueio suave não combina com gatilho que não é de dopamina', async () => {
    const action = { type: 'soft-block', message: 'Pausa' };
    await rule({ trigger: { type: 'low-checkin' }, action }).expect(400);
    const ok = await rule({ trigger: { type: 'dopamine-source' }, action }).expect(201);
    await http
      .patch(`/monitoring/${USER}/if-then-rules/${ok.body._id}`)
      .send({ trigger: { type: 'low-checkin' } })
      .expect(400);
    await rule({
      trigger: { type: 'dopamine-source' },
      action: { type: 'hard-block', message: 'Não' },
    }).expect(400);
  });

  it('marca a interrupção no Bloco Maker, venha o sinal antes ou depois, sem cobrar Sanidade', async () => {
    const start = Date.now() - 3_600_000;
    const at = (minutes: number) => new Date(start + minutes * 60_000).toISOString();
    await signal({ occurredAt: at(10) }).expect(201);
    await signal({ occurredAt: at(20), durationSeconds: 15 }).expect(201);
    const sessions = conn.collection('pomodoro_sessions');
    await http
      .post(`/pomodoro/sessions/${USER}`)
      .send({
        kind: 'maker',
        taskId: 't1',
        plannedSeconds: 3600,
        actualSeconds: 3600,
        completed: true,
        startedAt: at(0),
        endedAt: at(60),
      })
      .expect(201);
    await new Promise((r) => setTimeout(r, 300));
    await signal({ occurredAt: at(40), dopamineCategory: 'games' }).expect(201);

    const session = await sessions.findOne({ userId: USER });
    expect(session?.interruptions).toMatchObject([
      { source: 'os-guardian', reason: 'other', note: 'Redes sociais' },
      { source: 'os-guardian', reason: 'other', note: 'Jogos' },
    ]);
    const charged = { userId: USER, cause: 'interruption' };
    expect(await conn.collection('vital_events').countDocuments(charged)).toBe(0);
  });

  it('regra pelo texto: entende sem IA, não salva sozinha e só recorre à IA quando precisa', async () => {
    const draft = (text: string) => http.post(`/monitoring/${USER}/if-then-rules/draft`).send({ text });

    const local = await draft('Se eu abrir o Instagram, então ler 1 página').expect(201);
    expect(local.body).toMatchObject({
      source: 'local',
      trigger: { type: 'dopamine-source', category: 'social' },
      action: { type: 'show-intention', message: 'Ler 1 página' },
    });
    expect(gemini.generateContent).not.toHaveBeenCalled();
    expect((await http.get(`/monitoring/${USER}/if-then-rules`)).body).toHaveLength(0);

    gemini.generateContent.mockResolvedValue(
      JSON.stringify({
        understood: true,
        name: 'Noite sem loja',
        trigger: 'dopamine-source',
        action: 'show-intention',
        message: 'Deixe no carrinho e decida amanhã.',
        category: 'shopping',
      }),
    );
    const ai = await draft('me segura nas promoções').expect(201);
    expect(ai.body).toMatchObject({ source: 'ai', trigger: { category: 'shopping' } });

    gemini.generateContent.mockClear();
    await http.patch(`/settings/${USER}`).send({ monitoringAiMaxPerDay: 0 }).expect(200);
    await draft('me segura nas promoções').expect(422);
    expect(gemini.generateContent).not.toHaveBeenCalled();
  });
});
