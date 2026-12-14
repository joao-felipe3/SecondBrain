import { describe, expect, it } from 'vitest';
import { SCRIPTS } from '../../features/hero/composables/useCombatChoreography';

describe('coreografia do combate', () => {
  it('carregando e em fluxo, os dois se enfrentam: o herói avança e acerta, o monstro avança e ataca', () => {
    for (const script of [SCRIPTS.CHARGING, SCRIPTS.FLOW_STATE]) {
      expect(script.some((b) => b.heroAt === 1 && b.impact === 'enemy')).toBe(true);
      expect(script.some((b) => b.enemyAt === 1 && b.enemy === 'attack')).toBe(true);
    }
  });

  it('só quem está colado no adversário acerta, e nunca os dois avançam juntos', () => {
    for (const b of Object.values(SCRIPTS).flat()) {
      if (b.impact === 'enemy') expect(b.heroAt).toBe(1);
      if (b.impact === 'hero' || b.impact === 'guard') expect(b.enemyAt).toBe(1);
      expect(b.heroAt + b.enemyAt).toBeLessThan(2);
    }
  });

  it('interrompido, o herói leva o golpe; parado, ninguém se mexe do lugar', () => {
    expect(SCRIPTS.INTERRUPTED.some((b) => b.impact === 'hero')).toBe(true);
    expect(SCRIPTS.IDLE.every((b) => b.heroAt === 0 && b.enemyAt === 0)).toBe(true);
  });
});
