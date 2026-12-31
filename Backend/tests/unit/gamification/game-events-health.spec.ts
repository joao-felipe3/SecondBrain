import { GameEventsListener } from '@src/gamification/listeners/game-events.listener';
import { DURABILITY_TUNING } from '@src/gamification/rules/durability-rules.util';
import { DomainEvents, HealthMealCompletedEvent, HealthPlanActionEvent } from '@src/shared/events';

describe('GameEventsListener — saúde ética e Durabilidade (Fase 19, itens 29, 31–33)', () => {
  function buildListener() {
    const ledger = { record: jest.fn().mockResolvedValue({ _id: 'entry-1' }) };
    const character = {
      settingsOf: jest.fn().mockResolvedValue({ gamificationEnabled: true, gamificationPaused: false }),
      tzOf: jest.fn().mockResolvedValue(0),
    };
    const hp = { damage: jest.fn() };
    const consistency = { breakStreak: jest.fn() };
    const anchors = { comboFrom: jest.fn(), mealsOn: jest.fn() };
    const durability = { recordSignal: jest.fn().mockResolvedValue(undefined) };
    const pressure = {};
    const effort = {};
    const events = { publish: jest.fn() };
    const energy = { spend: jest.fn().mockResolvedValue(-20) };

    const listener = new GameEventsListener(
      ledger as never,
      character as never,
      hp as never,
      consistency as never,
      anchors,
      durability as never,
      pressure as never,
      effort as never,
      events as never,
      energy as never,
    );

    return { listener, ledger, character, hp, consistency, durability, energy };
  }

  it('Item 31: refeição planejada e feita alimenta o pilar Alimentação da Durabilidade pela regularidade', async () => {
    const { listener, durability, hp, consistency } = buildListener();

    await listener.onHealthMealCompleted(
      new HealthMealCompletedEvent('user-1', {
        date: '2026-05-11',
        slotId: '2026-05-11:lunch',
        fromPlannedSlot: true,
      }),
    );

    expect(durability.recordSignal).toHaveBeenCalledWith(
      'user-1',
      'food',
      DURABILITY_TUNING.upkeepSignal,
      'upkeep',
      '2026-05-11',
    );
    expect(hp.damage).not.toHaveBeenCalled();
    expect(consistency.breakStreak).not.toHaveBeenCalled();
  });

  it('Item 31: ignora registro fora de slot planejado sem penalizar Durabilidade nem HP', async () => {
    const { listener, durability, hp } = buildListener();

    await listener.onHealthMealCompleted(
      new HealthMealCompletedEvent('user-1', {
        date: '2026-05-11',
        slotId: '',
        fromPlannedSlot: false,
      }),
    );

    expect(durability.recordSignal).not.toHaveBeenCalled();
    expect(hp.damage).not.toHaveBeenCalled();
  });

  it('Itens 29, 32 e 33: concede XP ético por treino/descanso/preparo conforme o plano e desconta Energia no treino de hoje', async () => {
    const { listener, ledger, energy, hp, consistency } = buildListener();
    const localToday = new Date().toISOString().slice(0, 10);

    await listener.onHealthPlanAction(
      new HealthPlanActionEvent('user-1', {
        action: 'planned_workout',
        refId: 'w-1',
        date: localToday,
        label: 'Treino concluído conforme o plano: Treino A',
        energyCost: 22,
      }),
    );

    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({
        userId: 'user-1',
        kind: 'bonus',
        deltas: { xp: 20 },
        idempotencyKey: `${DomainEvents.HealthPlanAction}:planned_workout:w-1`,
      }),
    );
    expect(energy.spend).toHaveBeenCalledWith('user-1', 22, 'effort', expect.any(Date));

    await listener.onHealthPlanAction(
      new HealthPlanActionEvent('user-1', {
        action: 'planned_rest_day',
        refId: 'rest:2026-05-12',
        date: '2026-05-12',
        label: 'Descanso planejado cumprido',
      }),
    );

    expect(ledger.record).toHaveBeenCalledWith(
      expect.objectContaining({
        deltas: { xp: 15 },
        idempotencyKey: `${DomainEvents.HealthPlanAction}:planned_rest_day:rest:2026-05-12`,
      }),
    );
    expect(hp.damage).not.toHaveBeenCalled();
    expect(consistency.breakStreak).not.toHaveBeenCalled();
  });

  it('não lança XP quando jogo está pausado ou desligado', async () => {
    const { listener, ledger, character, energy } = buildListener();
    character.settingsOf.mockResolvedValue({ gamificationEnabled: true, gamificationPaused: true });

    await listener.onHealthPlanAction(
      new HealthPlanActionEvent('user-1', {
        action: 'weekly_review',
        refId: 'review:2026-05-11',
        date: '2026-05-17',
        label: 'Revisão semanal',
      }),
    );

    expect(ledger.record).not.toHaveBeenCalled();
    expect(energy.spend).not.toHaveBeenCalled();
  });
});
