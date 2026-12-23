import { CombatEventsListener } from '@src/combat/listeners/combat-events.listener';
import { PomodoroSessionLoggedEvent } from '@src/shared/events';

const logged = (endedAt: string) =>
  new PomodoroSessionLoggedEvent('ana', {
    id: 's1',
    taskId: 't1',
    kind: 'focus',
    plannedSeconds: 1500,
    actualSeconds: 1500,
    completed: true,
    startedAt: new Date('2026-12-23T10:00:00Z'),
    endedAt: new Date(endedAt),
    interruptionCount: 0,
  });

describe('sessão que chega atrasada (feita sem internet)', () => {
  const combat = {
    getState: jest.fn().mockResolvedValue({ startedAt: '2026-12-23T11:00:00.000Z' }),
    finishCombat: jest.fn(),
  };
  const listener = new CombatEventsListener(combat as any, {} as any, {} as any);
  beforeEach(() => combat.finishCombat.mockClear());

  it('não encerra o combate do foco que começou depois dela', async () => {
    await listener.onPomodoroSessionLogged(logged('2026-12-23T10:25:00Z'));
    expect(combat.finishCombat).not.toHaveBeenCalled();
  });

  it('a sessão do combate atual continua encerrando', async () => {
    await listener.onPomodoroSessionLogged(logged('2026-12-23T11:25:00Z'));
    expect(combat.finishCombat).toHaveBeenCalledWith('ana', { completed: false });
  });
});
