import { CombatService } from '@src/combat/services/combat.service';
import { interruptionCauseKey, type VitalOrigin } from '@src/gamification/rules/vitals';
import { CharacterService } from '@src/gamification/services/character.service';
import { EnergyReaderService } from '@src/gamification/services/energy-reader.service';
import { VitalLogService } from '@src/gamification/services/vital-log.service';
import { absencesOf } from '../helpers/absences';

const U = 'ana';
type Row = { userId: string; vital: string; causeKey: string | null } & Record<string, unknown>;

/** Coleção em memória com o índice único de `causeKey`. */
function fakeEvents() {
  const rows: Row[] = [];
  const same = (a: Row, b: Row) =>
    a.userId === b.userId && a.vital === b.vital && a.causeKey === b.causeKey;
  return {
    rows,
    exists: jest.fn(async (q: Row) => (rows.some((r) => same(r, q)) ? { _id: 1 } : null)),
    create: jest.fn(async (row: Row) => {
      if (row.causeKey && rows.some((r) => same(r, row))) {
        throw Object.assign(new Error('E11000'), { code: 11000 });
      }
      rows.push(row);
    }),
  };
}

function setup(settings: Record<string, unknown> = {}) {
  const extra: Record<string, unknown> = {};
  const ledger = {
    getState: jest.fn(async () => ({ extra: { ...extra } })),
    setExtra: jest.fn(async (_u: string, patch: object) => void Object.assign(extra, patch)),
  };
  const events = fakeEvents();
  const vitals = new VitalLogService(events as never);
  const energy = new EnergyReaderService(ledger as never, vitals);
  const none = {} as never;
  const character = new CharacterService(
    ledger as never,
    { getSettings: async () => settings } as never,
    none,
    none,
    none,
    none,
    none,
    energy,
    vitals,
    none,
    absencesOf(),
  );
  return { extra, events, vitals, energy, character };
}

const interruption: VitalOrigin = { source: 'app', cause: 'interruption', causeKey: 'k1' };

describe('Contrato dos vitais (ADR-023)', () => {
  it('a mesma causa cobra Sanidade uma vez só; outra causa cobra de novo', async () => {
    const { character, extra, events } = setup();
    expect(await character.drainSanity(U, 10, interruption)).toBe(10);
    expect(await character.drainSanity(U, 10, interruption)).toBe(0);
    expect(extra.sanity).toBe(90);
    expect(await character.drainSanity(U, 10, { ...interruption, causeKey: 'k2' })).toBe(10);
    expect(extra.sanity).toBe(80);
    expect(events.rows).toHaveLength(2);
    expect(events.rows[0]).toMatchObject({ vital: 'sanity', delta: -10, value: 90, source: 'app' });
  });

  it('Modo Gentil não cobra nem registra', async () => {
    const { character, events } = setup({ gentleMode: true });
    expect(await character.drainSanity(U, 10, interruption)).toBe(0);
    expect(events.rows).toHaveLength(0);
  });

  it('sem chave, mudanças iguais contam cada uma, e o registro guarda só o que mudou de fato', async () => {
    const { character, extra, events } = setup();
    extra.sanity = 97;
    const focus: VitalOrigin = { source: 'app', cause: 'focus' };
    expect(await character.restoreSanity(U, 2, focus)).toBe(2);
    expect(await character.restoreSanity(U, 2, focus)).toBe(1);
    expect(await character.restoreSanity(U, 2, focus)).toBe(0);
    expect(events.rows.map((r) => r.delta)).toEqual([2, 1]);
  });

  it('corrida: se o índice único recusa, a mudança conta como repetida; outro erro sobe', async () => {
    const { vitals, events } = setup();
    const change = { userId: U, vital: 'sanity' as const, delta: -5, value: 95, ...interruption };
    await vitals.record(change);
    events.exists.mockResolvedValue(null);
    expect(await vitals.record(change)).toBe(false);
    events.create.mockRejectedValueOnce(new Error('banco fora'));
    await expect(vitals.record({ ...change, causeKey: 'k9' })).rejects.toThrow('banco fora');
  });

  it('o check-in de Energia grava a origem manual e a diferença para a leitura anterior', async () => {
    const { energy, events } = setup();
    await energy.recordManual(U, 85);
    await energy.recordManual(U, 40);
    expect(events.rows).toMatchObject([
      { vital: 'energy', delta: 25, value: 85, source: 'manual', cause: 'checkin' },
      { vital: 'energy', delta: -45, value: 40, source: 'manual', cause: 'checkin' },
    ]);
  });

  it('a chave da interrupção muda depois de contada e a cada combate novo', () => {
    const startedAt = new Date('2026-12-21T12:00:00Z');
    const base = { _id: 's1', startedAt, interruptionCount: 0 };
    expect(interruptionCauseKey(base)).toBe(interruptionCauseKey({ ...base }));
    expect(interruptionCauseKey({ ...base, interruptionCount: 1 })).not.toBe(interruptionCauseKey(base));
    expect(interruptionCauseKey({ ...base, startedAt: new Date('2026-12-21T13:00:00Z') })).not.toBe(
      interruptionCauseKey(base),
    );
  });

  it('app e Guardião avisando a mesma quebra ao mesmo tempo cobram Sanidade uma vez', async () => {
    const { character, extra, energy, events } = setup();
    character.modifierState = jest.fn().mockResolvedValue({ unlockedSkillIds: [], today: '2026-12-21' });
    const now = new Date('2026-12-21T12:10:00Z');
    // cada chamada lê a sua cópia da sessão, como no banco
    const session = () => ({
      _id: 's1',
      userId: U,
      state: 'CHARGING',
      startedAt: new Date('2026-12-21T12:00:00Z'),
      lastTickAt: now,
      interruptedAt: null,
      focusedSeconds: 600,
      interruptionCount: 0,
      save: jest.fn(),
    });
    const combat = new CombatService(
      { findOne: () => ({ exec: async () => session() }) } as never,
      {} as never,
      character,
      energy,
      { emitInterrupted: jest.fn(), emitState: jest.fn() } as never,
      {} as never,
      { evaluateAndRetreat: async () => ({ triggered: false }) } as never,
    );
    await Promise.all([
      combat.interruptCombat(U, 'manual', now),
      combat.interruptCombat(U, 'combo-breaker', now),
    ]);
    const drains = events.rows.filter((r) => r.cause === 'interruption');
    expect(drains).toHaveLength(1);
    expect(extra.sanity).toBe(100 + (drains[0].delta as number));
  });
});
