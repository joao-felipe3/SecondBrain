import { createPinia, setActivePinia } from 'pinia';
import { beforeEach, describe, expect, it } from 'vitest';
import { flowMoment, openingMoment } from '~/features/hero/composables/useFocusMoments';
import { useCombatStore, type CombatSnapshot } from '~/stores/combat';

function snapshot(extra: Partial<CombatSnapshot> = {}): CombatSnapshot {
  return {
    userId: 'u',
    taskId: 't',
    projectId: null,
    entityId: null,
    state: 'CHARGING',
    dps: 1,
    flowThresholdMinutes: 16,
    energyLevel: 3,
    energyRisk: 'low',
    focusedSeconds: 0,
    damageDealt: 0,
    interruptionCount: 0,
    focusKind: 'focus',
    startedAt: null,
    interruptedAt: null,
    entity: null,
    ...extra,
  } as CombatSnapshot;
}

describe('momentos do foco', () => {
  beforeEach(() => setActivePinia(createPinia()));

  it('o Fluxo só aparece na passagem do aquecimento para o Flow', () => {
    expect(flowMoment('CHARGING', 'FLOW_STATE')).toBe('flow');
    expect(flowMoment('INTERRUPTED', 'FLOW_STATE')).toBeNull();
    expect(flowMoment('IDLE', 'CHARGING')).toBeNull();
    expect(flowMoment(undefined, 'FLOW_STATE')).toBeNull();
  });

  it('a Abertura só aparece no começo do foco de quem a desbloqueou', () => {
    expect(openingMoment('IDLE', 'CHARGING', ['exec_blitz_opener'])).toBe('opening');
    expect(openingMoment('INTERRUPTED', 'CHARGING', ['exec_blitz_opener'])).toBeNull();
    expect(openingMoment('IDLE', 'CHARGING', [])).toBeNull();
  });

  it('o Escudo só conta depois da primeira leitura, para recarregar a página não repetir o momento', () => {
    const combat = useCombatStore();
    combat.applySnapshot(snapshot({ shieldUsedDay: '2026-12-21' }));
    expect(combat.shieldHolds).toBe(0);
    combat.applySnapshot(snapshot({ shieldUsedDay: '2026-12-21' }));
    expect(combat.shieldHolds).toBe(0);
    combat.applySnapshot(snapshot({ shieldUsedDay: '2026-12-22' }));
    expect(combat.shieldHolds).toBe(1);
  });

  it('o segundo uso no mesmo dia também aparece', () => {
    const combat = useCombatStore();
    combat.applySnapshot(snapshot({ shieldUsedDay: '2026-12-21', shieldUses: 1 }));
    combat.applySnapshot(snapshot({ shieldUsedDay: '2026-12-21', shieldUses: 2 }));
    expect(combat.shieldHolds).toBe(1);
  });

  it('o primeiro uso do dia, depois de uma leitura sem escudo, conta', () => {
    const combat = useCombatStore();
    combat.applySnapshot(snapshot());
    combat.applySnapshot(snapshot({ shieldUsedDay: '2026-12-21' }));
    expect(combat.shieldHolds).toBe(1);
  });
});
