import { startGameHarness, type GameHarness } from './helpers/game-harness';
import { DEFAULT_GAME_USER_ID } from '@src/gamification/services/character.service';
import { CharacterController } from '@src/gamification/controllers/character.controller';

jest.setTimeout(60_000);

const U = DEFAULT_GAME_USER_ID;
const NOW = new Date('2026-12-21T15:00:00.000Z');
let h: GameHarness;

beforeAll(async () => {
  h = await startGameHarness();
});
afterAll(async () => {
  await h.stop();
});
beforeEach(async () => {
  await h.reset();
});

const hpLoss = (key: string, hp: number, day: string, at: string, why: string) =>
  h.ledger.record({
    userId: U,
    kind: 'hp-change',
    deltas: { hp },
    idempotencyKey: key,
    dayKey: day,
    occurredAt: new Date(at),
    explanation: [why],
  });

const byVital = (view: Awaited<ReturnType<GameHarness['vitalsView']['view']>>) =>
  Object.fromEntries(view.vitals.map((v) => [v.vital, v]));

describe('GET /character/:userId/vitals com banco de verdade (Fase 14, Fatia 1)', () => {
  it('o HP volta no tempo desfazendo as perdas e lista o motivo mais recente primeiro', async () => {
    await hpLoss('hp-a', -10, '2026-12-17', '2026-12-17T15:00:00.000Z', 'Prazo vencido');
    await hpLoss('hp-b', -5, '2026-12-20', '2026-12-20T15:00:00.000Z', 'Dia sem ação');
    // fora da janela de 7 dias: não pode aparecer nas razões
    await hpLoss('hp-old', -3, '2026-12-01', '2026-12-01T15:00:00.000Z', 'Antigo');

    const hp = byVital(await h.vitalsView.view(U, { tzOffsetMinutes: 0 }, NOW)).hp;
    expect(hp.max).toBe(100);
    expect(hp.reasons.map((r) => r.label)).toEqual(['Dia sem ação', 'Prazo vencido']);
    expect(hp.reasons.map((r) => r.delta)).toEqual([-5, -10]);
    expect(hp.trend).toHaveLength(7);
    expect(hp.trend[6].value).toBe(hp.value);
    expect(hp.trend[0].value).toBe(Math.min(100, hp.value + 15));
  });

  it('Energia e Sanidade: valor anterior à janela, dias parados e motivos por origem', async () => {
    await h.vitalLog.record({
      userId: U,
      vital: 'sanity',
      delta: -20,
      value: 80,
      source: 'app',
      cause: 'deadline',
      causeKey: 'old',
      occurredAt: new Date('2026-12-10T12:00:00.000Z'),
    });
    await h.vitalLog.record({
      userId: U,
      vital: 'sanity',
      delta: -30,
      value: 50,
      source: 'app',
      cause: 'interruption',
      causeKey: 'recent',
      occurredAt: new Date('2026-12-19T12:00:00.000Z'),
    });
    await h.vitalLog.record({
      userId: U,
      vital: 'energy',
      delta: 0,
      value: 70,
      source: 'manual',
      cause: 'checkin',
      occurredAt: new Date('2026-12-21T09:00:00.000Z'),
    });
    // outro usuário não vaza para a leitura
    await h.vitalLog.record({
      userId: 'outra-pessoa',
      vital: 'sanity',
      delta: -90,
      value: 10,
      source: 'app',
      cause: 'deadline',
      occurredAt: new Date('2026-12-20T12:00:00.000Z'),
    });

    await h.ledger.setExtra(U, { sanity: 50 }); // o valor atual vem do estado, o registro só conta a história
    const v = byVital(await h.vitalsView.view(U, { tzOffsetMinutes: 0 }, NOW));
    expect(v.sanity.trend.map((p) => p.value)).toEqual([80, 80, 80, 80, 50, 50, 50]);
    expect(v.sanity.reasons).toHaveLength(1);
    expect(v.sanity.reasons[0]).toMatchObject({ delta: -30, label: 'Foco interrompido', source: 'app' });
    expect(v.energy.reasons[0]).toMatchObject({ label: 'Check-in de energia', source: 'manual' });
  });

  it('Durabilidade: tendência e sinais recentes vêm da janela de sinais', async () => {
    for (const day of ['2026-12-19', '2026-12-20', '2026-12-21']) {
      await h.durability.recordSignal(U, 'sleep', 30, 'manual', day);
    }
    const v = byVital(await h.vitalsView.view(U, { tzOffsetMinutes: 0 }, NOW)).durability;
    expect(v.trend).toHaveLength(7);
    expect(v.reasons.length).toBeGreaterThan(0);
    expect(v.reasons[0].label).toBe('Sono: 30');
  });

  it('a rota devolve os quatro vitais, na ordem, passando o fuso da pessoa', async () => {
    const none = undefined as never;
    const controller = new CharacterController(
      h.character,
      h.ledger,
      none,
      none,
      none,
      none,
      h.vitalsView,
      h.pressure,
    );
    const body = await controller.vitalsView(U, { tzOffsetMinutes: 0 });
    expect(body.vitals.map((x) => x.vital)).toEqual(['hp', 'energy', 'sanity', 'durability']);
    expect(body.today).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
