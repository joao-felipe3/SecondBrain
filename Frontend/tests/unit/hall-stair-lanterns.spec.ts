import { describe, expect, it } from 'vitest';
import {
  isResting,
  LANTERNS,
  litAt,
  PUSH,
  swingStep,
  type Swing,
} from '~/features/hall/composables/stairLanterns';

describe('lampiões da escada em caracol', () => {
  it('are all out before the climb and all lit at the end', () => {
    expect(LANTERNS.map((_, i) => litAt(i, 0))).toEqual(LANTERNS.map(() => 0));
    LANTERNS.forEach((_, i) => expect(litAt(i, 1)).toBeCloseTo(1));
  });

  it('light one after the other, never a higher one before a lower one', () => {
    for (let progress = 0; progress <= 1; progress += 0.05) {
      const flames = LANTERNS.map((_, i) => litAt(i, progress));
      expect([...flames].sort((a, b) => b - a)).toEqual(flames);
    }
  });

  it('swing within a believable angle and stop by themselves', () => {
    let swing: Swing = { angle: 0, speed: PUSH };
    let widest = 0;
    for (let n = 0; n < 60 * 8; n++) {
      swing = swingStep(swing, 1 / 60);
      widest = Math.max(widest, Math.abs(swing.angle));
    }
    expect(isResting(swing)).toBe(true);
    for (const { sway } of LANTERNS) {
      expect(widest * sway).toBeGreaterThan(2);
      // mais que isto e o vizinho, ou a voluta do suporte, estaria no caminho
      expect(widest * sway).toBeLessThan(6.5);
    }
  });
});
