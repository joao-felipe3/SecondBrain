import { describe, expect, it } from 'vitest';
import {
  climberAt,
  climbersProgress,
  CLIMB_MS,
  COLUMN,
  CRYSTALS_AT_ONCE,
  litAt,
} from '~/features/hall/composables/crystalAscent';

const steps = Array.from({ length: 101 }, (_, i) => climberAt(i / 100));

describe('cristais que sobem a escada em caracol', () => {
  it('climbs from the first step to the top, growing through the four sizes', () => {
    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!.y).toBeLessThan(steps[i - 1]!.y);
      expect(steps[i]!.stage).toBeGreaterThanOrEqual(steps[i - 1]!.stage);
    }
    expect(steps[0]!.stage).toBe(0);
    expect(steps.at(-1)!.stage).toBe(3);
    expect(new Set(steps.map((c) => c.stage)).size).toBe(4);
  });

  it('goes around the column: in front, on the left, behind and on the right', () => {
    expect(steps.some((c) => c.depth > 0.9)).toBe(true);
    expect(steps.some((c) => c.depth < -0.9)).toBe(true);
    expect(Math.min(...steps.map((c) => c.x))).toBeLessThan(COLUMN.x);
    expect(Math.max(...steps.map((c) => c.x))).toBeGreaterThan(COLUMN.x + COLUMN.w);
  });

  it('fades in and out at the ends and flashes only right after growing', () => {
    expect(steps[0]!.alpha).toBe(0);
    expect(steps.at(-1)!.alpha).toBeCloseTo(0);
    expect(steps[0]!.flash).toBe(0);
    const grew = steps.findIndex((c, i) => i > 0 && c.stage > steps[i - 1]!.stage);
    expect(steps[grew]!.flash).toBeGreaterThan(0.5);
  });

  it('starts spread along the stairs and repeats after a whole climb', () => {
    const start = climbersProgress(0);
    expect(start).toHaveLength(CRYSTALS_AT_ONCE);
    expect(Math.max(...start) - Math.min(...start)).toBeGreaterThan(0.5);
    climbersProgress(CLIMB_MS).forEach((u, i) => expect(u).toBeCloseTo(start[i]!));
  });

  it('shows a crystal only after the light has reached it', () => {
    const box = { y: 700, h: 1920 };
    expect(litAt(2400, 0, box)).toBe(0);
    expect(litAt(2400, 0.4, box)).toBe(1);
    expect(litAt(1000, 0.4, box)).toBe(0);
    expect(litAt(700, 1, box)).toBe(1);
  });
});
