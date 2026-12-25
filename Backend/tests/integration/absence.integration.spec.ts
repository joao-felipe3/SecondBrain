/**
 * Fase 17B, itens 22 e 23: modo ausência e a volta depois de sumir. Sobe o `AppModule` contra um MongoDB em memória.
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { getConnectionToken } from '@nestjs/mongoose';
import { Test } from '@nestjs/testing';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { Types, type Connection } from 'mongoose';
// eslint-disable-next-line @typescript-eslint/no-require-imports
import request = require('supertest');
import { AbsenceService } from '@src/absence/absence.service';
import { addDays, localDayKey } from '@src/gamification/rules/game-days.util';
import { CharacterService } from '@src/gamification/services/character.service';
import { GameLedgerService } from '@src/gamification/services/game-ledger.service';
import { NightPlanService } from '@src/projects/services/planning/night-plan.service';
import { SettingsService } from '@src/settings/settings.service';
import { DEFAULT_USER_ID as U } from '@src/shared/user/default-user';

jest.setTimeout(120_000);

const tzOffsetMinutes = 180;
const today = localDayKey(new Date(), tzOffsetMinutes);
const day = (n: number) => addDays(today, n);
/** Meio-dia local. */
const noon = (n: number) => new Date(`${day(n)}T15:00:00.000Z`);

describe('Modo ausência e volta', () => {
  let mongo: MongoMemoryServer;
  let app: INestApplication;
  let conn: Connection;
  let http: ReturnType<typeof request>;
  let absences: AbsenceService;
  let ledger: GameLedgerService;
  let character: CharacterService;

  beforeAll(async () => {
    mongo = await MongoMemoryServer.create();
    process.env.MONGODB_URI = mongo.getUri('absence');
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
    const inner = { strict: false };
    absences = app.get(AbsenceService, inner);
    ledger = app.get(GameLedgerService, inner);
    character = app.get(CharacterService, inner);
    // uma vez só: ligar as penalidades perdoa o passado, e isso acontece em segundo plano
    await app.get(SettingsService, inner).updateSettings(U, { penaltiesEnabled: true });
  });
  afterAll(async () => {
    await app?.close();
    await mongo?.stop();
  });
  beforeEach(async () => {
    const used = ['absences', 'app_changes', 'character_state', 'game_ledger', 'night_plans', 'tasks'];
    for (const name of [...used, 'fresh_start_logs', 'routine_blocks']) {
      await conn.collection(name).deleteMany({});
    }
  });

  const create = async (name: string, deadline: Date | null) =>
    (await http.post('/tasks').send({ name, pomodorosPlanned: 1, deadline }).expect(201)).body
      ._id as string;
  const read = async (id: string) =>
    (await conn.collection('tasks').findOne({ _id: new Types.ObjectId(id) }))!;
  const mark = (from: number, to: number) =>
    http.post('/absences').send({ from: day(from), to: day(to), tzOffsetMinutes });
  const act = (n: number) =>
    ledger.record({
      userId: U,
      kind: 'task-completed',
      deltas: {},
      idempotencyKey: `act:${n}`,
      dayKey: day(n),
      occurredAt: noon(n),
    });
  /** O jogo começou há 15 dias, com ação até `last`, e a última visita foi nesse dia. */
  const playedUntil = async (last: number) => {
    await character.snapshot(U, { tzOffsetMinutes }, noon(-15));
    await absences.visit(U, tzOffsetMinutes, noon(last));
    for (let n = -15; n <= last; n += 1) await act(n);
  };
  const snapshot = async () => (await character.snapshot(U, { tzOffsetMinutes })) as any;
  const changes = async () => (await http.get('/app-changes').expect(200)).body as any[];

  it('marca, junta o que encosta, encerra antes e apaga', async () => {
    const first = (await mark(-1, 3).expect(201)).body;
    expect(first.periods).toEqual([expect.objectContaining({ from: day(-1), to: day(3) })]);
    const { periods } = (await mark(4, 6).expect(201)).body;
    expect(periods).toEqual([expect.objectContaining({ from: day(-1), to: day(6) })]);

    const ended = await http
      .post(`/absences/${periods[0].id}/end`)
      .send({ tzOffsetMinutes })
      .expect(200);
    expect(ended.body.periods).toEqual([expect.objectContaining({ from: day(-1), to: day(-1) })]);
    await http.post(`/absences/${periods[0].id}/end`).send({ tzOffsetMinutes }).expect(409);
    await http.delete(`/absences/${periods[0].id}`).expect(200);
    expect((await http.get('/absences').expect(200)).body).toEqual({ periods: [], comeback: null });
    await http.delete(`/absences/${periods[0].id}`).expect(404);
    await http.delete('/absences/qualquer').expect(404);
  });

  it('recusa período invertido, longo, antigo demais ou com dia que não existe', async () => {
    await mark(3, 1).expect(400);
    await mark(0, 400).expect(400);
    await mark(-400, -390).expect(400);
    await http
      .post('/absences')
      .send({ from: '2026-02-31', to: '2026-03-02', tzOffsetMinutes })
      .expect(400);
    await http
      .post('/absences')
      .send({ from: day(0), to: day(1) })
      .expect(400);
  });

  it('não vê nem apaga o período de outra pessoa', async () => {
    const { periods } = (await mark(0, 1).expect(201)).body;
    const other = await http.get('/absences?userId=outra').expect(200);
    expect(other.body.periods).toEqual([]);
    await http.delete(`/absences/${periods[0].id}?userId=outra`).expect(404);
  });

  it('nada vence na ausência: plano vazio, sem plano da noite, e o prazo gravado não muda', async () => {
    const id = await create('Relatório', noon(0));
    const before = (await read(id)).deadline;
    await http
      .post(`/routine/${U}`)
      .send({
        name: 'Trabalho',
        kind: 'work',
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        startMinute: 540,
        durationMinutes: 240,
      })
      .expect(201);
    await mark(0, 2).expect(201);

    const url = `/day-plan?date=${today}&tzOffsetMinutes=${tzOffsetMinutes}`;
    const plan = (await http.get(url).expect(200)).body;
    expect(plan).toMatchObject({ top: [], risks: [], away: { from: day(0), to: day(2) } });
    await app.get(NightPlanService, { strict: false }).build(U, today);
    expect(await conn.collection('night_plans').countDocuments()).toBe(0);
    const budget = (await http.get(`/routine/${U}/budget?date=${today}`).expect(200)).body;
    expect(budget.routineMinutes).toBe(0);
    expect((await read(id)).deadline).toEqual(before);
  });

  it('período que já passou devolve vida e sequência e aparece no que o app mudou', async () => {
    await playedUntil(-8);
    await ledger.setExtra(U, { lastVisitDay: day(0) });
    const broken = await snapshot();
    expect(broken.hp).toBeLessThan(100);
    expect(broken.streak.current).toBe(0);

    const { body } = await mark(-7, -1).expect(201);
    expect(body.restored).toEqual({ hp: 100 - broken.hp, streak: 8 });
    expect(await snapshot()).toMatchObject({ hp: 100, streak: { current: 8 } });
    const [change] = await changes();
    expect(change).toMatchObject({ source: 'absence', canUndo: false });
    expect(change.title).toMatch(
      /^Ausência de \d\d\/\d\d a \d\d\/\d\d: \d+ de vida e a sequência de 8 dias voltaram$/,
    );
  });

  describe('volta', () => {
    const visit = async () =>
      (await http.post('/absences/visit').send({ tzOffsetMinutes }).expect(200)).body;
    const answer = (over: object = {}) =>
      http.post('/absences/comeback').send({
        wasAway: false,
        focusTaskIds: [],
        moves: [],
        archiveTaskIds: [],
        tzOffsetMinutes,
        ...over,
      });

    it('a primeira visita, a do dia seguinte e a de dois dias parados não perguntam nada', async () => {
      expect((await visit()).comeback).toBeNull();
      for (const n of [-1, -3]) {
        await ledger.setExtra(U, { lastVisitDay: day(n) });
        expect((await visit()).comeback).toBeNull();
      }
    });

    it('três dias sem abrir: não tira vida, pergunta até responder e recomeça', async () => {
      await playedUntil(-6);
      const [late, focus, old, habitless] = [
        await create('Vencida', noon(-3)),
        await create('Foco', noon(-2)),
        await create('Velha', noon(-20)),
        await create('Sem data', null),
      ];
      const first = await visit();
      expect(first.comeback).toEqual({ from: day(-5), to: day(-1), reason: 'unused' });
      expect((await snapshot()).hp).toBe(100);
      // recarregar a página não perde a pergunta
      expect((await visit()).comeback).toEqual(first.comeback);
      expect(first.periods).toEqual([]);

      const { body } = await answer({
        wasAway: true,
        focusTaskIds: [focus, habitless],
        moves: [{ taskId: late, to: day(4) }],
        archiveTaskIds: [old],
      }).expect(200);
      expect(body.comeback).toBeNull();
      expect(body.periods).toEqual([expect.objectContaining({ from: day(-5), to: day(-1) })]);
      expect(body.restored.streak).toBe(10);
      expect((await snapshot()).streak.current).toBe(10);

      expect(await read(late)).toMatchObject({ deadline: noon(4) });
      expect((await read(late)).postponeCount ?? 0).toBe(0);
      expect(await read(focus)).toMatchObject({ deadline: noon(0), priority: 4, status: 'doing' });
      expect((await read(habitless)).deadline ?? null).toBeNull();
      expect(await read(old)).toMatchObject({ shelf: 'archived' });
      expect(await conn.collection('fresh_start_logs').findOne({ dayKey: today })).toMatchObject({
        milestoneType: 'comeback',
        status: 'applied',
      });
      await answer().expect(409);
    });

    it('sem contar como ausência, a vida fica e a sequência não volta', async () => {
      await playedUntil(-6);
      await visit();
      const { body } = await answer().expect(200);
      expect(body).toEqual({ periods: [], comeback: null });
      expect(await snapshot()).toMatchObject({ hp: 100, streak: { current: 0 } });
    });

    it('devolve a vida que o app já tinha tirado enquanto ninguém o abria', async () => {
      await playedUntil(-6);
      // outro programa leu a ficha no meio do sumiço, antes de ele contar como sumiço
      await ledger.setExtra(U, { lastVisitDay: null });
      const { hp } = await snapshot();
      expect(hp).toBeLessThan(100);
      await ledger.setExtra(U, { lastVisitDay: day(-6) });
      expect((await visit()).restored).toEqual({ hp: 100 - hp, streak: null });
      expect((await changes())[0].title).toMatch(/^Sem abrir o app de .*: \d+ de vida voltaram$/);
    });

    it('a ausência marcada que acabou também abre a tela, e "Voltei antes" também', async () => {
      await playedUntil(-6);
      await mark(-5, -1).expect(201);
      expect((await visit()).comeback).toEqual({ from: day(-5), to: day(-1), reason: 'away' });
      expect((await http.post('/absences/comeback/dismiss').expect(200)).body.comeback).toBeNull();
      expect((await visit()).comeback).toBeNull();

      const [{ id }] = (await mark(0, 5).expect(201)).body.periods;
      const ended = await http.post(`/absences/${id}/end`).send({ tzOffsetMinutes }).expect(200);
      expect(ended.body.comeback).toMatchObject({ to: day(-1), reason: 'away' });
    });

    it('recusa quatro focos e dia que já passou', async () => {
      await playedUntil(-6);
      await visit();
      const id = () => new Types.ObjectId().toString();
      await answer({ focusTaskIds: [id(), id(), id(), id()] }).expect(400);
      await answer({ moves: [{ taskId: id(), to: day(-1) }] }).expect(400);
      expect((await visit()).comeback).not.toBeNull();
    });
  });
});
