/** Integração da Fase 13, Fatia 4: a tela da intenção é do cliente, e o backend registra a escolha. */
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

describe('Guardião do OS, Fatia 4 (Fase 13)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('guardian-s4');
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
    // sem isto, os testes dependeriam da hora em que rodam
    await http
      .patch(`/monitoring/${USER}/guardian`)
      .send({ schedule: { mode: 'always' } })
      .expect(200);
  });

  const signal = () =>
    http
      .post(`/monitoring/${USER}/signals`)
      .send({
        source: 'os-guardian',
        dopamineCategory: 'social',
        durationSeconds: 60,
        tzOffsetMinutes: 0,
      })
      .expect(201);
  const rule = async (type: string, name = 'Se eu abrir rede social') => {
    const res = await http
      .post(`/monitoring/${USER}/if-then-rules`)
      .send({
        name,
        trigger: { type: 'dopamine-source' },
        action: { type, message: 'Ler 1 página' },
        cooldownMinutes: 5,
      })
      .expect(201);
    return (res.body as { _id: string })._id;
  };
  const choose = (body: Record<string, unknown>) =>
    http
      .post(`/monitoring/${USER}/guardian/interventions`)
      .send({ clientEventId: 'e1', occurredAt: new Date().toISOString(), ...body });
  const pending = async () =>
    (await http.get(`/monitoring/${USER}/interventions`).expect(200)).body as unknown[];
  const logs = () => conn.collection('intervention_logs').find({}).toArray();

  it('o sinal não repete no app o que o cliente já mostra', async () => {
    await rule('show-intention');
    await rule('soft-block');
    await signal();
    expect(await logs()).toHaveLength(0);
  });

  it('cada escolha tem o seu estado e nenhuma volta como aviso no app', async () => {
    const ruleId = await rule('show-intention');
    const expected = {
      back: 'accepted',
      snooze: 'snoozed',
      pass: 'bypassed',
      dismiss: 'dismissed',
    };
    for (const choice of Object.keys(expected)) {
      await choose({ ruleId, choice, clientEventId: choice }).expect(201);
    }
    const stored = await logs();
    expect(Object.fromEntries(stored.map((l) => [l.clientEventId, l.status]))).toEqual(expected);
    expect(stored[0]).toMatchObject({
      origin: 'os-guardian',
      title: 'Se eu abrir rede social',
      message: 'Ler 1 página',
      actionType: 'show-intention',
    });
    expect(await pending()).toHaveLength(0);
  });

  it('um reenvio não vira outro registro nem troca a escolha', async () => {
    const ruleId = await rule('show-intention');
    await choose({ ruleId, choice: 'back' }).expect(201);
    await choose({ ruleId, choice: 'pass' }).expect(201);
    expect((await logs()).map((l) => l.status)).toEqual(['accepted']);
  });

  it('"5 minutos e volto" não impede os outros avisos da mesma fonte', async () => {
    await choose({ ruleId: await rule('show-intention'), choice: 'snooze' }).expect(201);
    await rule('gentle-nudge', 'Lembrete');
    await signal();
    expect(await pending()).toHaveLength(1);
  });

  it('recusa escolha desconhecida e regra que não existe', async () => {
    const ruleId = await rule('show-intention');
    await choose({ ruleId, choice: 'hard' }).expect(400);
    await choose({ ruleId: 'x', choice: 'back' }).expect(400);
    await choose({ ruleId: '6b29c9130fbf85351b472edc', choice: 'back' }).expect(404);
  });

  describe('silêncio fora do trabalho e da rotina', () => {
    const setSchedule = (schedule: Record<string, unknown>) =>
      http.patch(`/monitoring/${USER}/guardian`).send({ schedule });
    const windows = async () =>
      (await http.get(`/monitoring/${USER}/guardian/sync?tzOffsetMinutes=180`).expect(200)).body
        .activeWindows as Array<{ startsAt: number; endsAt: number }> | null;
    const covers = (list: Array<{ startsAt: number; endsAt: number }>, at: number) =>
      list.some((w) => at >= w.startsAt && at < w.endsAt);

    it('a sincronização leva as janelas prontas, e "a qualquer hora" vem nula', async () => {
      expect(await windows()).toBeNull();
      await setSchedule({ mode: 'routine' }).expect(200);
      const awake = await windows();
      expect(awake).toHaveLength(3);
      expect(awake![0].endsAt - awake![0].startsAt).toBe(16 * 3_600_000);
    });

    it('fora do horário o tempo conta, mas nenhum aviso sai', async () => {
      await rule('gentle-nudge');
      // meia hora que começa daqui a 2 h, no relógio do teste (tz 0)
      const minute = (h: number) => {
        const at = new Date(Date.now() + h * 3_600_000);
        return at.getUTCHours() * 60 + at.getUTCMinutes();
      };
      const every = [0, 1, 2, 3, 4, 5, 6];
      const custom = { mode: 'custom', daysOfWeek: every };
      await setSchedule({ ...custom, startMinute: minute(2), endMinute: minute(2.5) }).expect(200);
      expect(covers((await windows())!, Date.now())).toBe(false);
      await signal();
      expect(await conn.collection('context_signals').countDocuments()).toBe(1);
      expect(await logs()).toHaveLength(0);

      await setSchedule({ ...custom, startMinute: minute(-1), endMinute: minute(1) }).expect(200);
      await signal();
      expect(await logs()).toHaveLength(1);
    });

    it('recusa horário fora do dia e lista de dias vazia', async () => {
      await setSchedule({ mode: 'custom', startMinute: 1440 }).expect(400);
      await setSchedule({ mode: 'custom', daysOfWeek: [] }).expect(400);
      await setSchedule({ mode: 'nunca' }).expect(400);
    });
  });

  describe('bloqueio suave no foco e nas pausas', () => {
    const announce = (body: Record<string, unknown>) =>
      http.post(`/monitoring/${USER}/guardian/focus`).send(body);
    const sync = async () =>
      (await http.get(`/monitoring/${USER}/guardian/sync`).expect(200)).body as {
        focus: { phase: string; endsAt: number; taskName: string | null } | null;
        softBlock: Record<string, boolean>;
        breakDomains: string[];
      };
    const inMinutes = (n: number) => new Date(Date.now() + n * 60_000);

    it('a sessão do cronômetro chega ao cliente e some quando acaba', async () => {
      const endsAt = inMinutes(25);
      const body = { phase: 'focus', endsAt: endsAt.toISOString(), taskName: ' Ler o capítulo 3 ' };
      await announce(body).expect(201);
      const running = await sync();
      expect(running.focus).toEqual({
        phase: 'focus',
        endsAt: endsAt.getTime(),
        taskName: 'Ler o capítulo 3',
      });
      expect(running.softBlock).toEqual({ focus: true, breaks: true });
      expect(running.breakDomains).toContain('instagram.com');

      await announce({}).expect(201);
      expect((await sync()).focus).toBeNull();
    });

    it('uma sessão vencida não vale, e nenhuma passa de 3 horas', async () => {
      await announce({ phase: 'focus', endsAt: inMinutes(-1).toISOString() }).expect(201);
      expect((await sync()).focus).toBeNull();
      await announce({ phase: 'break', endsAt: inMinutes(60 * 24).toISOString() }).expect(201);
      expect((await sync()).focus!.endsAt).toBeLessThanOrEqual(inMinutes(180).getTime());
      await conn.collection('guardian_focus').updateMany({}, { $set: { endsAt: inMinutes(-1) } });
      expect((await sync()).focus).toBeNull();
      await announce({ phase: 'focus' }).expect(400);
      await announce({ phase: 'soneca', endsAt: inMinutes(5).toISOString() }).expect(400);
    });

    it('liga e desliga cada parte sem mexer na outra', async () => {
      await http
        .patch(`/monitoring/${USER}/guardian`)
        .send({ softBlock: { breaks: false } })
        .expect(200);
      expect((await sync()).softBlock).toEqual({ focus: true, breaks: false });
    });

    it('registra a escolha sem regra, com a sessão e a fonte', async () => {
      await choose({ phase: 'focus', category: 'social', choice: 'pass' }).expect(201);
      await choose({ phase: 'break', choice: 'back', clientEventId: 'e2' }).expect(201);
      const stored = await logs();
      expect(
        stored.map(({ title, message, status, actionType, ruleId }) => [
          title,
          message,
          status,
          actionType,
          ruleId,
        ]),
      ).toEqual([
        ['Bloqueio suave no foco', 'Fonte: Redes sociais', 'bypassed', 'soft-block', null],
        ['Bloqueio suave na pausa', 'Fonte: Pausa Limpa', 'accepted', 'soft-block', null],
      ]);
      expect(await pending()).toHaveLength(0);
      await choose({ choice: 'pass' }).expect(400);
    });
  });

  describe('contador e aviso da cota', () => {
    // um fuso em que agora é meio-dia: nenhum sinal cai na virada do dia
    const now = new Date();
    const TZ = now.getUTCHours() * 60 + now.getUTCMinutes() - 720;
    const quota = (dailyQuotaMinutes: number | null) =>
      http
        .patch(`/monitoring/${USER}/guardian`)
        .send({ categories: [{ id: 'social', dailyQuotaMinutes }] })
        .expect(200);
    const spend = async (minutes: number) =>
      (
        await http
          .post(`/monitoring/${USER}/signals`)
          .send({
            source: 'os-guardian',
            dopamineCategory: 'social',
            durationSeconds: minutes * 60,
            tzOffsetMinutes: TZ,
            continuation: true,
          })
          .expect(201)
      ).body as { notices?: Array<Record<string, unknown>> };
    const usage = async () =>
      (await http.get(`/monitoring/${USER}/guardian/usage?tzOffsetMinutes=${TZ}`).expect(200)).body
        .usage;

    it('soma o tempo de hoje por categoria, igual no app e na sincronização', async () => {
      expect(await usage()).toEqual({});
      await spend(2);
      await spend(1);
      expect(await usage()).toEqual({ social: 180 });
      const sync = await http.get(`/monitoring/${USER}/guardian/sync?tzOffsetMinutes=${TZ}`).expect(200);
      expect(sync.body.usage).toEqual(await usage());
    });

    it('sem regra, avisa uma vez aos 80%, no Guardião e não no app', async () => {
      await quota(10);
      expect((await spend(5)).notices).toBeUndefined();
      const { notices } = await spend(3);
      expect(notices).toEqual([
        {
          title: 'Redes sociais: perto da cota de hoje',
          message: 'É só para você saber: a escolha é sua.',
          category: 'social',
          usedMinutes: 8,
          quotaMinutes: 10,
        },
      ]);
      expect((await spend(5)).notices).toBeUndefined();
      expect(await pending()).toHaveLength(0);
      expect((await logs()).map((l) => [l.origin, l.triggerType, l.status])).toEqual([
        ['os-guardian', 'dopamine-quota', 'dismissed'],
      ]);
    });

    it('com regra, vale o texto e o limite dela, e o padrão se cala', async () => {
      await quota(10);
      await http
        .post(`/monitoring/${USER}/if-then-rules`)
        .send({
          name: 'Metade',
          trigger: { type: 'dopamine-quota', category: 'social', quotaPercent: 50 },
          action: { type: 'gentle-nudge', message: 'Respira' },
        })
        .expect(201);
      expect((await spend(5)).notices).toMatchObject([{ title: 'Metade', message: 'Respira' }]);
      expect((await spend(4)).notices).toBeUndefined();
    });

    it('no modo privado, o aviso da regra sai sem o texto dela, com a contagem', async () => {
      await quota(10);
      await http.patch(`/settings/${USER}`).send({ privateMode: true }).expect(200);
      await http
        .post(`/monitoring/${USER}/if-then-rules`)
        .send({
          name: 'Metade',
          trigger: { type: 'dopamine-quota', category: 'social', quotaPercent: 50 },
          action: { type: 'gentle-nudge', message: 'Respira' },
        })
        .expect(201);
      const { notices } = await spend(5);
      expect(notices).toMatchObject([
        { title: expect.stringMatching(/: aviso da cota de hoje$/), usedMinutes: 5, quotaMinutes: 10 },
      ]);
      expect(JSON.stringify(notices)).not.toMatch(/Metade|Respira/);
    });

    it('o aviso padrão desligado se cala, e a regra da pessoa continua', async () => {
      const patch = { mutedSuggestions: ['quota-notice', 'inventada'] };
      const saved = await http.patch(`/settings/${USER}`).send(patch).expect(200);
      expect(saved.body).toMatchObject({ mutedSuggestions: ['quota-notice'] });
      await quota(10);
      expect((await spend(9)).notices).toBeUndefined();
    });

    it('sem cota, só conta', async () => {
      await quota(null);
      expect((await spend(60)).notices).toBeUndefined();
      expect(await logs()).toHaveLength(0);
    });
  });

  describe('relatório da semana e o que o Guardião fez', () => {
    it('junta sinais, sessões e regras, e a sugestão é aceita como veio', async () => {
      const now = Date.now();
      for (let i = 0; i < 5; i += 1) {
        await http
          .post(`/monitoring/${USER}/signals`)
          .send({
            source: 'os-guardian',
            dopamineCategory: 'social',
            durationSeconds: 600,
            occurredAt: new Date(now - (i + 1) * 3_600_000).toISOString(),
            tzOffsetMinutes: 0,
          })
          .expect(201);
      }
      const report = async () =>
        (await http.get(`/monitoring/${USER}/guardian/report?tzOffsetMinutes=0`).expect(200)).body as {
          totalSeconds: number;
          suggestion: Record<string, unknown> | null;
        };
      const first = await report();
      expect(first.totalSeconds).toBe(3000);
      const { reason, ...suggested } = first.suggestion!;
      expect(reason).toContain('5 vezes');
      await http.post(`/monitoring/${USER}/if-then-rules`).send(suggested).expect(201);
      expect((await report()).suggestion).toBeNull();
    });

    it('o histórico traz só o que é do Guardião, do mais novo para o mais antigo', async () => {
      const ruleId = await rule('show-intention');
      const old = new Date(Date.now() - 60_000).toISOString();
      await choose({ ruleId, choice: 'back', occurredAt: old }).expect(201);
      await choose({ phase: 'focus', category: 'games', choice: 'pass', clientEventId: 'e2' }).expect(
        201,
      );
      await conn.collection('intervention_logs').insertOne({ userId: USER, origin: 'app' });
      const history = async (query = '') =>
        (await http.get(`/monitoring/${USER}/guardian/history${query}`).expect(200)).body as Array<
          Record<string, unknown>
        >;
      expect((await history()).map(({ title, status }) => [title, status])).toEqual([
        ['Bloqueio suave no foco', 'bypassed'],
        ['Se eu abrir rede social', 'accepted'],
      ]);
      expect(await history('?limit=1')).toHaveLength(1);
      await http.get(`/monitoring/${USER}/guardian/history?limit=1000`).expect(400);
    });
  });
});
