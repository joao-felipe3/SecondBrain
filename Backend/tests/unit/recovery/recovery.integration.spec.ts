import type { Model } from 'mongoose';
import { AdventureState, AdventureStateSchema } from '@src/adventure/schemas/adventure-state.schema';
import { AdventureService } from '@src/adventure/services/adventure.service';
import { VitalEvent } from '@src/gamification/schemas/vital-event.schema';
import { InterventionLog, InterventionLogSchema } from '@src/monitoring/schemas/intervention-log.schema';
import { InterventionEngineService } from '@src/monitoring/services/intervention-engine.service';
import { RecoveryService } from '@src/recovery/recovery.service';
import { startGameHarness, type GameHarness } from '../gamification/helpers/game-harness';

const U = 'u1';
const HOUR = 3_600_000;
const NOW = new Date('2026-12-22T15:00:00.000Z');
const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR);
const STRETCH = '2026-12-22T13:30:00.000Z';

describe('Recuperação e pausa ultradiana (integração)', () => {
  let h: GameHarness;
  let logs: Model<InterventionLog>;
  let states: Model<AdventureState>;
  let recovery: RecoveryService;

  beforeAll(async () => {
    h = await startGameHarness();
    logs = h.conn.model<InterventionLog>(InterventionLog.name, InterventionLogSchema);
    states = h.conn.model<AdventureState>(AdventureState.name, AdventureStateSchema);
    const engine = new InterventionEngineService(
      logs,
      {} as never,
      {} as never,
      {
        find: () => Promise.resolve([]),
      } as never,
    );
    const adventure = new AdventureService(states, h.character, {} as never, {} as never);
    recovery = new RecoveryService(
      h.character,
      h.ledger,
      h.energy,
      engine,
      adventure,
      logs,
      h.sessionModel,
      h.conn.model<VitalEvent>(VitalEvent.name),
    );
  }, 60_000);
  afterAll(() => h.stop());
  beforeEach(async () => {
    await h.reset();
    await Promise.all([logs.deleteMany({}), states.deleteMany({})]);
    await h.ledger.setExtra(U, { sanity: 40 });
  });

  const herbs = async () => (await states.findOne({ userId: U }).lean())?.herbs ?? 0;
  const openBreak = () => logs.findOne({ userId: U, triggerType: 'ultradian-break' }).lean();

  it('a quest devolve Sanidade, a Energia gasta hoje, XP e uma erva', async () => {
    await h.energy.recordManual(U, 60, NOW);
    await h.energy.spend(U, 2, 'effort', NOW);
    await recovery.complete(U, 'sigh', 120, later(-2));
    const before = await herbs();
    const result = await recovery.complete(U, 'walk', 600, NOW);
    expect(result.rewarded).toBe(true);
    expect(result.gained).toMatchObject({ sanity: 12, xp: 5, herbs: 1 });
    expect(await herbs()).toBe(before + 1);
    // a Energia nunca passa da leitura da manhã
    expect((await h.energy.read(U, NOW)).level).toBe(60);
    expect(result.character.energy).toBe(60);
  });

  it('sem prêmio na mesma hora nem depois da terceira, e nem com o jogo pausado', async () => {
    expect((await recovery.complete(U, 'sigh', 120, NOW)).rewarded).toBe(true);
    const again = await recovery.complete(U, 'sigh', 120, later(0.5));
    expect(again).toMatchObject({ rewarded: false, gained: { sanity: 0, xp: 0, herbs: 0 } });
    expect((await recovery.complete(U, 'sigh', 120, later(1.1))).rewarded).toBe(true);
    expect((await recovery.complete(U, 'sigh', 120, later(2.2))).rewarded).toBe(true);
    expect((await recovery.complete(U, 'sigh', 120, later(3.3))).rewarded).toBe(false);
    expect((await h.ledger.getState(U)).extra.sanity).toBe(64);

    h.settings.gamificationPaused = true;
    expect((await recovery.complete(U, 'sigh', 120, later(30))).rewarded).toBe(false);
  });

  it('dois toques juntos valem um prêmio, e o tempo precisa ter passado', async () => {
    const both = await Promise.all([
      recovery.complete(U, 'sigh', 120, NOW),
      recovery.complete(U, 'sigh', 120, NOW),
    ]);
    expect(both.filter((r) => r.rewarded)).toHaveLength(1);
    await expect(recovery.complete(U, 'walk', 60, later(5))).rejects.toThrow('ainda não');
  });

  it('a pausa é sugerida uma vez por sequência e premia depois de 3 min', async () => {
    expect(await recovery.breakDue(U, STRETCH)).toEqual({ show: true });
    expect(await openBreak()).toMatchObject({ origin: 'vitals', actionType: 'suggest-break' });
    await recovery.breakAnswer(U, STRETCH, 'pause', NOW);
    expect((await openBreak())?.status).toBe('accepted');
    expect((await recovery.breakTaken(U, STRETCH, 60, NOW)).rewarded).toBe(false);
    expect(await recovery.breakTaken(U, STRETCH, 200, NOW)).toMatchObject({
      rewarded: true,
      gained: { sanity: 5, xp: 5 },
    });
    expect((await recovery.breakTaken(U, STRETCH, 200, NOW)).rewarded).toBe(false);
    expect(await recovery.breakDue(U, STRETCH)).toEqual({ show: false });
  });

  it('adiar volta para a tela; deixar passar não custa nada e não pergunta de novo', async () => {
    await recovery.breakDue(U, STRETCH);
    await recovery.breakAnswer(U, STRETCH, 'snooze');
    expect((await openBreak())?.status).toBe('snoozed');
    expect(await recovery.breakDue(U, STRETCH)).toEqual({ show: true });
    expect((await openBreak())?.status).toBe('pending');
    await recovery.breakAnswer(U, STRETCH, 'bypass');
    expect((await openBreak())?.status).toBe('bypassed');
    expect(await recovery.breakDue(U, STRETCH)).toEqual({ show: false });
    expect((await recovery.breakTaken(U, STRETCH, 200, NOW)).rewarded).toBe(false);
    expect((await h.ledger.getState(U)).extra.sanity).toBe(40);
  });

  it('não sugere com a opção desligada ou com as notificações silenciadas', async () => {
    h.settings.ultradianBreakEnabled = false;
    expect(await recovery.breakDue(U, STRETCH)).toEqual({ show: false });
    h.settings.ultradianBreakEnabled = true;
    h.settings.silenceNotifications = true;
    expect(await recovery.breakDue(U, STRETCH)).toEqual({ show: false });
    expect(await logs.countDocuments()).toBe(0);
  });

  it('o ritmo vem das sessões gravadas, e o valor fixado ganha', async () => {
    await h.sessionModel.insertMany(
      Array.from({ length: 10 }, (_, i) => {
        const startedAt = later(-24 * (i + 1));
        return {
          userId: U,
          taskId: 't',
          kind: 'maker',
          plannedSeconds: 5400,
          actualSeconds: 70 * 60,
          completed: true,
          startedAt,
          endedAt: new Date(startedAt.getTime() + 70 * 60_000),
        };
      }),
    );
    expect(await recovery.rhythm(U, NOW)).toEqual({ minutes: 70, source: 'learned', samples: 10 });
    h.settings.ultradianBreakMinutes = 85;
    expect(await recovery.rhythm(U, NOW)).toMatchObject({ minutes: 85, source: 'fixed' });
  });
});
