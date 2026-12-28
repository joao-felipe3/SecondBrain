/** Integração da Fase 13, Fatia 5: contrato de foco, saída com atrito, emergência e quebras registradas. */
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import type { Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { GeminiExecutorService } from '@src/ai/services/core/gemini-executor.service';
import { GameEventsListener } from '@src/gamification/listeners/game-events.listener';
import { EXIT_PHRASE } from '@src/monitoring/rules/focus-contract.util';
import {
  FocusContractService,
  type FocusContractsView,
} from '@src/monitoring/services/focus-contract.service';
import { GuardianConfigService } from '@src/monitoring/services/guardian-config.service';

jest.setTimeout(120_000);

const USER = 'default-user';
const MIN = 60_000;

describe('Guardião do OS, Fatia 5 (Fase 13)', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let service: FocusContractService;
  let guardianConfig: GuardianConfigService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('guardian-s5');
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
    service = app.get(FocusContractService);
    guardianConfig = app.get(GuardianConfigService);
  });

  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });

  let now: number;
  beforeEach(async () => {
    await Promise.all(Object.values(conn.collections).map((c) => c.deleteMany({})));
    await http
      .patch(`/settings/${USER}`)
      .send({ monitoringEnabled: true, monitoringPaused: false, penaltiesEnabled: true })
      .expect(200);
    now = Date.now();
  });

  const base = `/monitoring/${USER}/guardian`;
  const at = (minutes: number) => new Date(now + minutes * MIN);
  const body = (from: number, to: number, extra: Record<string, unknown> = {}) => ({
    startsAt: at(from).toISOString(),
    endsAt: at(to).toISOString(),
    categories: ['social', 'games'],
    waitMinutes: 10,
    weeklyExitLimit: 1,
    confirmed: true,
    ...extra,
  });
  const create = (from: number, to: number, extra: Record<string, unknown> = {}) =>
    http.post(`${base}/contracts`).send(body(from, to, extra));
  const make = async (from: number, to: number, extra: Record<string, unknown> = {}) => {
    const view = (await create(from, to, extra).expect(201)).body as FocusContractsView;
    return view.open.find((c) => c.endsAt === at(to).toISOString())!.id;
  };
  const list = async () => (await http.get(`${base}/contracts`).expect(200)).body as FocusContractsView;
  const event = (contractId: string, kind: string, minutes: number, extra: object = {}) =>
    http.post(`${base}/contract-events`).send({
      clientEventId: `${kind}-1`,
      contractId,
      kind,
      occurredAt: at(minutes).toISOString(),
      ...extra,
    });
  const history = async () =>
    (await http.get(`${base}/history`).expect(200)).body as Array<{ title: string; message: string }>;

  it('nasce desligado: sem contrato, a sincronização não traz nenhum', async () => {
    expect((await list()).open).toEqual([]);
    expect((await http.get(`${base}/sync`).expect(200)).body.contract).toBeNull();
  });

  it('só liga com confirmação explícita, fontes escolhidas e fim definido', async () => {
    await create(0, 60, { confirmed: false }).expect(400);
    await create(0, 60, { confirmed: undefined }).expect(400);
    await create(0, 60, { endsAt: undefined }).expect(400);
    await create(0, 60, { categories: [] }).expect(400);
    await create(0, 10).expect(400);
    await create(0, 24 * 60 + 1).expect(400);
    await create(-30, 60).expect(400);
    await create(15 * 24 * 60, 15 * 24 * 60 + 60).expect(400);
    await http.patch(`/settings/${USER}`).send({ monitoringPaused: true }).expect(200);
    await create(0, 60).expect(400);
    expect((await list()).open).toEqual([]);
  });

  it('o cliente recebe o contrato que vale agora, ou o próximo, e o que nunca é coberto', async () => {
    const later = await make(120, 180);
    const sync = async () => (await http.get(`${base}/sync`).expect(200)).body;
    expect((await sync()).contract).toMatchObject({ id: later, startsAt: at(120).getTime() });
    const current = await make(0, 60);
    const { contract, fixedAllowlist } = await sync();
    expect(contract).toMatchObject({
      id: current,
      endsAt: at(60).getTime(),
      categories: ['social', 'games'],
    });
    expect(fixedAllowlist).toContainEqual({ matchType: 'app', pattern: 'taskmgr.exe' });
    expect((await list()).open.map((c) => c.state)).toEqual(['active', 'scheduled']);
    await create(30, 90).expect(400);
    await create(60, 120).expect(201);
  });

  it('agendado cancela sem atrito; valendo, não', async () => {
    const later = await make(120, 180);
    const current = await make(0, 60);
    await http.delete(`${base}/contracts/${later}`).expect(200);
    await http.delete(`${base}/contracts/${current}`).expect(400);
    await http.delete(`${base}/contracts/x`).expect(404);
    await http.delete(`/monitoring/outra/guardian/contracts/${current}`).expect(404);
    const { open, recent } = await list();
    expect([open[0].id, recent[0].state]).toEqual([current, 'cancelled']);
  });

  describe('consequências no jogo (item 16)', () => {
    const settings = (patch: object) => http.patch(`/settings/${USER}`).send(patch).expect(200);
    const bonuses = async () =>
      (await conn.collection('game_ledger').find({ userId: USER, kind: 'bonus' }).toArray()).map(
        (entry) => entry.deltas.xp,
      );
    /** Um contrato de `minutes` que o Guardião viu valendo. Os seguintes do dia vêm depois dele. */
    const live = async (from: number, minutes: number) => {
      const id = await make(from, from + minutes);
      await service.forGuardian(USER, at(from + 1));
      return id;
    };
    const recent = async (minutes: number, id: string) =>
      (await service.overview(USER, at(minutes))).recent.find((c) => c.id === id);
    const leave = async () => {
      const id = await make(0, 120);
      await service.requestExit(USER, id, at(1));
      const { stakes } = await service.confirmExit(USER, id, EXIT_PHRASE, at(12));
      return stakes;
    };
    const focusXp = async (minutes: number) => {
      const end = at(minutes);
      // direto no jogo: a rota recusa sessões no futuro
      await app.get(GameEventsListener).onSessionLogged({
        userId: USER,
        session: {
          id: `s${minutes}`,
          kind: 'maker',
          plannedSeconds: 5400,
          actualSeconds: 5400,
          completed: true,
          startedAt: new Date(end.getTime() - 5400_000).toISOString(),
          endedAt: end.toISOString(),
        },
      } as never);
      const entry = await conn
        .collection('game_ledger')
        .findOne({ userId: USER, kind: 'focus-session', 'source.refId': `s${minutes}` });
      if (!entry) throw new Error('o foco não rendeu nada');
      return entry;
    };

    it('cumprido rende XP depois da tolerância, com teto e uma vez só', async () => {
      const id = await live(0, 90);
      expect((await recent(95, id))?.bonusXp).toBeNull();
      expect((await recent(101, id))?.bonusXp).toBe(15);
      await service.forGuardian(USER, at(102));
      expect(await bonuses()).toEqual([15]);
      expect((await recent(103, id))?.bonusXp).toBe(15);
    });

    it('dois pedidos ao mesmo tempo pagam uma vez e guardam o valor pago', async () => {
      const id = await live(0, 24 * 60);
      const late = 24 * 60 + 11;
      await Promise.all([1, 2, 3].map(() => service.overview(USER, at(late))));
      expect(await bonuses()).toEqual([20]);
      expect((await recent(late, id))?.bonusXp).toBe(20);
    });

    it('sem bônus: deixar passar, quebra, emergência ou Guardião que não estava lá', async () => {
      const passed = await live(0, 30);
      await service.recordChoice(
        USER,
        { clientEventId: 'p-1', choice: 'pass', occurredAt: at(5).toISOString() },
        at(6),
      );
      const broken = await live(31, 30);
      await service.recordEvent(
        USER,
        {
          clientEventId: 'q-1',
          contractId: broken,
          kind: 'client-closed',
          occurredAt: at(40).toISOString(),
        },
        at(41),
      );
      const urgent = await live(62, 30);
      await service.emergency(USER, urgent, undefined, at(70));
      const unseen = await make(93, 123);
      await service.overview(USER, at(200));
      expect(await bonuses()).toEqual([]);
      expect((await recent(200, passed))?.bonusXp).toBe(0);
      expect((await recent(200, unseen))?.state).toBe('kept');
      expect((await service.overview(USER, at(200))).stakes.penaltyUntil).toBeNull();
    });

    it('sair antes corta 15% do XP por 2 horas, e só dali para a frente', async () => {
      expect(await leave()).toEqual({
        bonus: true,
        exitPenalty: true,
        penaltyUntil: at(132).toISOString(),
      });
      const [before, during, after] = [await focusXp(5), await focusXp(60), await focusXp(140)];
      expect(during.modifiers).toContain('contract-exit');
      expect(during.deltas.xp).toBe(Math.round(before.deltas.xp * 0.85));
      expect(during.deltas.xp).toBeLessThan(before.deltas.xp);
      expect(during.deltas.coins).toBe(before.deltas.coins);
      expect(after.deltas).toEqual(before.deltas);
    });

    it.each([{ gentleMode: true }, { penaltiesEnabled: false }])(
      'com %o, sair não custa nada',
      async (patch) => {
        await settings(patch);
        expect(await leave()).toMatchObject({ exitPenalty: false, penaltyUntil: null });
        expect((await focusXp(60)).modifiers).not.toContain('contract-exit');
      },
    );
  });

  describe('listas congeladas', () => {
    const app = (pattern: string) => ({ matchType: 'app', pattern });
    const setGames = (category: Record<string, unknown>) =>
      http
        .patch(base)
        .send({ categories: [{ id: 'games', ...category }] })
        .expect(200);
    const allow = (pattern: string) =>
      http
        .post(`/monitoring/${USER}/privacy-rules`)
        .send({ pattern, matchType: 'app', forcedLabel: 'productive' })
        .expect(201);
    const lists = async () => {
      const { categories, ignored } = (await http.get(`${base}/sync`).expect(200)).body as {
        categories: Array<Record<string, unknown>>;
        ignored: unknown[];
      };
      return { games: categories.find((c) => c.id === 'games'), ignored };
    };

    it('mudar as listas com ele valendo só vale quando ele acabar', async () => {
      await setGames({ sources: [app('jogo.exe')] });
      await allow('aula.exe');
      const id = await make(0, 60);
      await setGames({ enabled: false, sources: [], dailyQuotaMinutes: 30 });
      await allow('jogo.exe');
      expect(await lists()).toEqual({
        games: { id: 'games', enabled: true, sources: [app('jogo.exe')], dailyQuotaMinutes: 30 },
        ignored: [app('aula.exe')],
      });
      await http.post(`${base}/contracts/${id}/emergency`).send({}).expect(201);
      const after = await lists();
      expect(after.games).toMatchObject({ enabled: false, sources: [] });
      expect(after.ignored).toHaveLength(2);
    });

    it('categoria desligada entra no contrato, e o agendado leva as listas de quando começa', async () => {
      await setGames({ enabled: false, sources: [app('jogo.exe')] });
      const id = await make(30, 90);
      expect((await lists()).games).toMatchObject({ enabled: false });
      await setGames({ sources: [app('outro.exe')] });
      await conn.collection('focus_contracts').updateOne({}, { $set: { startsAt: at(-1) } });
      // a primeira coisa que chega depois do começo é a própria mudança
      await setGames({ sources: [] });
      expect((await lists()).games).toMatchObject({ enabled: true, sources: [app('outro.exe')] });
      expect((await list()).open[0]).toMatchObject({ id, state: 'active' });
    });
  });

  describe('saída antecipada', () => {
    it('pede espera e frase, e o pedido vence', async () => {
      const id = await make(0, 240);
      const confirm = (minute: number, phrase = EXIT_PHRASE) =>
        service.confirmExit(USER, id, phrase, at(minute));
      await expect(confirm(1)).rejects.toThrow('Peça para sair');
      await service.requestExit(USER, id, at(1));
      const again = await service.requestExit(USER, id, at(5));
      expect(again.open[0].exit!.readyAt).toBe(at(11).toISOString());
      await expect(confirm(10)).rejects.toThrow('espera');
      await expect(confirm(12, 'quero sair')).rejects.toThrow('frase');
      await expect(confirm(41)).rejects.toThrow('Peça para sair');

      await service.requestExit(USER, id, at(50));
      await service.withdrawExit(USER, id, at(55));
      await expect(confirm(61)).rejects.toThrow('Peça para sair');

      await service.requestExit(USER, id, at(70));
      const { open, recent, exitsUsed } = await confirm(
        80,
        ' escolho sair do contrato, antes da hora. ',
      );
      expect([open, exitsUsed]).toEqual([[], 1]);
      expect(recent[0]).toMatchObject({ state: 'left-early', endedAt: at(80).toISOString() });
      expect(await history()).toMatchObject([{ title: 'Contrato de foco: saída antecipada' }]);
    });

    it('tem limite em 7 dias, e a emergência não depende dele', async () => {
      const first = await make(0, 60);
      await service.requestExit(USER, first, at(1));
      await service.confirmExit(USER, first, EXIT_PHRASE, at(11));
      const second = await make(60, 120);
      await expect(service.requestExit(USER, second, at(61))).rejects.toThrow('emergência');
      const ended = await service.emergency(USER, second, undefined, at(61));
      expect(ended.recent.map((c) => c.state).sort()).toEqual(['emergency', 'left-early']);

      const week = 7 * 24 * 60;
      const third = await make(week + 5, week + 65);
      await expect(service.requestExit(USER, third, at(week + 12))).resolves.toBeTruthy();
    });
  });

  it('emergência encerra na hora, sem motivo obrigatório, e só uma vez', async () => {
    const id = await make(0, 60);
    const res = await http.post(`${base}/contracts/${id}/emergency`).send({}).expect(201);
    expect(res.body.open).toEqual([]);
    expect((await http.get(`${base}/sync`).expect(200)).body.contract).toBeNull();
    await http.post(`${base}/contracts/${id}/emergency`).send({ reason: 'x' }).expect(400);
    expect(await history()).toEqual([
      expect.objectContaining({
        title: 'Contrato de foco: emergência',
        message: 'Sem motivo informado.',
      }),
    ]);
  });

  it('a emergência do computador vale mesmo atrasada ou com o relógio atrasado', async () => {
    const id = await make(0, 60);
    const reason = 'Ligação da escola';
    const res = await event(id, 'emergency', -600, { reason }).expect(201);
    expect(res.body).toEqual({ recorded: true });
    expect((await list()).recent[0]).toMatchObject({ state: 'emergency', endReason: reason });
    expect((await event(id, 'emergency', 0).expect(201)).body).toEqual({ recorded: false });
  });

  it('a quebra fica registrada uma vez, sem encerrar o contrato nem mexer no herói', async () => {
    const id = await make(0, 60);
    expect((await event(id, 'client-closed', 5).expect(201)).body).toEqual({ recorded: true });
    expect((await event(id, 'client-closed', 5).expect(201)).body).toEqual({ recorded: false });
    expect((await event(id, 'paused', 61).expect(201)).body).toEqual({ recorded: false });
    expect((await event(id, 'paused', -10).expect(201)).body).toEqual({ recorded: false });
    await event(id, 'hard-block', 5).expect(400);
    const { open } = await list();
    expect(open[0].state).toBe('active');
    expect(open[0].breaches).toMatchObject([{ kind: 'client-closed', at: at(5).toISOString() }]);
    expect((await service.overview(USER, at(61))).recent[0].state).toBe('broken');
    expect(await history()).toHaveLength(1);
    expect(await conn.collection('vital_events').countDocuments()).toBe(0);
    expect((await http.get(`/monitoring/${USER}/interventions`).expect(200)).body).toEqual([]);
  });

  it('"deixar passar" conta no contrato, e sem quebra ele termina cumprido', async () => {
    const id = await make(0, 60);
    for (const [clientEventId, choice] of [
      ['a', 'pass'],
      ['a', 'pass'],
      ['b', 'back'],
    ]) {
      await http
        .post(`${base}/interventions`)
        .send({
          clientEventId,
          choice,
          phase: 'contract',
          category: 'social',
          occurredAt: new Date(Date.now() + 1000).toISOString(),
        })
        .expect(201);
    }
    expect((await list()).open[0]).toMatchObject({ id, passes: 1 });
    expect((await history())[0]).toMatchObject({
      title: 'Contrato de foco',
      message: 'Fonte: Redes sociais',
    });
    expect((await service.overview(USER, at(60))).recent[0]).toMatchObject({ state: 'kept', passes: 1 });
  });

  describe('bloqueio duro no contrato (item 13)', () => {
    it('usa minimizar por padrão, aceita pedir fechamento normal e recusa ação inválida', async () => {
      const def = await make(0, 60);
      expect((await list()).open[0]).toMatchObject({ id: def, appAction: 'minimize' });
      expect((await http.get(`${base}/sync`).expect(200)).body.contract).toMatchObject({
        id: def,
        appAction: 'minimize',
      });

      const close = await make(60, 120, { appAction: 'close' });
      expect((await list()).open.find((c) => c.id === close)).toMatchObject({ appAction: 'close' });

      await create(120, 180, { appAction: 'kill' }).expect(400);
    });

    it('registra intervenção de contrato como hard-block no histórico', async () => {
      await make(0, 60, { appAction: 'close' });
      await http
        .post(`${base}/interventions`)
        .send({
          clientEventId: 'hard-back-1',
          choice: 'back',
          phase: 'contract',
          category: 'games',
          occurredAt: new Date(Date.now() + 500).toISOString(),
        })
        .expect(201);
      const saved = await conn.collection('intervention_logs').findOne({ clientEventId: 'hard-back-1' });
      expect(saved).toMatchObject({
        actionType: 'hard-block',
        status: 'accepted',
        dopamineCategory: 'games',
      });
    });
  });

  describe('escalada no dia (item 15)', () => {
    it('nasce desligada, sobe por categoria com reincidências, libera na emergência e zera no dia seguinte', async () => {
      const initial = (await http.get(`${base}/sync?tzOffsetMinutes=180`).expect(200)).body.escalation;
      expect(initial).toMatchObject({
        enabled: false,
        appAction: 'minimize',
        hits: {},
        releasedToday: false,
      });

      await http
        .patch(base)
        .send({ escalation: { enabled: true, appAction: 'close' } })
        .expect(200);

      const postChoice = (clientEventId: string, phase: string, category: string, choice: string) =>
        http
          .post(`${base}/interventions`)
          .send({
            clientEventId,
            phase,
            category,
            choice,
            occurredAt: new Date().toISOString(),
          })
          .expect(201);

      await postChoice('esc-1', 'escalation-warn', 'social', 'pass');
      await postChoice('esc-2', 'escalation-soft', 'social', 'snooze');
      await postChoice('esc-3', 'escalation-hard', 'social', 'back');
      await postChoice('esc-4', 'escalation-warn', 'news', 'pass');

      const today = (await http.get(`${base}/escalation?tzOffsetMinutes=180`).expect(200)).body;
      expect(today).toMatchObject({
        enabled: true,
        appAction: 'close',
        hits: { social: 2, news: 1 },
        releasedToday: false,
      });

      const released = (
        await http
          .post(`${base}/escalation/emergency`)
          .send({
            clientEventId: 'esc-emg-1',
            reason: 'Precisei consultar uma mensagem urgente',
            tzOffsetMinutes: 180,
          })
          .expect(201)
      ).body;
      expect(released.releasedToday).toBe(true);
      // idempotente por clientEventId
      await http
        .post(`${base}/escalation/emergency`)
        .send({ clientEventId: 'esc-emg-1', reason: 'duplicado', tzOffsetMinutes: 180 })
        .expect(201);
      const emgLogs = await conn
        .collection('intervention_logs')
        .countDocuments({ userId: USER, clientEventId: 'esc-emg-1' });
      expect(emgLogs).toBe(1);

      // no dia seguinte volta ao padrão automaticamente
      const tomorrow = new Date(Date.now() + 24 * 60 * 60_000);
      const nextDay = await guardianConfig.escalationState(USER, 180, tomorrow);
      expect(nextDay).toMatchObject({
        enabled: true,
        appAction: 'close',
        hits: {},
        releasedToday: false,
      });
    });
  });
});
