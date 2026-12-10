import { describe, expect, it } from 'vitest';
import { transformPoint } from '~/composables/scene/meshMath';
import {
  EYE,
  GEARS,
  cameraMatrix,
  GEARS_BOX,
  MODULE,
  PENDULUM,
  buildGears,
  handAngles,
  partMatrix,
  swingAngle,
  toothPhaseSum,
  wheelAngle,
} from '~/features/day/composables/useGears';

describe('engrenagens do /day', () => {
  it('as rodas se tocam: a distância dos centros é a soma dos raios primitivos', () => {
    const main = GEARS[0]!;
    for (const gear of GEARS.slice(1)) {
      expect(Math.hypot(gear.x - main.x, gear.y - main.y)).toBeCloseTo(main.pitch + gear.pitch, 5);
    }
    expect(main.pitch).toBeCloseTo((main.teeth * MODULE) / 2, 5);
  });

  it('os dentes encaixam nos vãos e continuam encaixados enquanto giram', () => {
    for (const gear of GEARS.slice(1)) {
      for (const deg of [0, 7, 33.3, 90, 211, 1234]) {
        expect(toothPhaseSum(gear, deg)).toBeCloseTo(0.5, 5);
      }
    }
  });

  it('rodas encaixadas giram em sentidos opostos, na razão dos dentes', () => {
    const [main, upper] = [GEARS[0]!, GEARS[1]!];
    const delta = wheelAngle(upper, 10) - wheelAngle(upper, 0);
    expect(delta).toBeCloseTo((-10 * main.teeth) / upper.teeth, 5);
  });

  it('todas as peças ficam dentro da parede lisa à esquerda (x 0 a 0,14; y 0,10 a 0,64 da arte)', () => {
    const maxX = 0.14 * 3840;
    const minY = 0.1 * 2161;
    const maxY = 0.64 * 2161;
    for (const gear of GEARS) {
      const reach = gear.pitch + MODULE;
      expect(gear.x - reach).toBeGreaterThanOrEqual(0);
      expect(gear.x + reach).toBeLessThanOrEqual(maxX + 10);
      expect(gear.y - reach).toBeGreaterThanOrEqual(minY);
      expect(gear.y + reach).toBeLessThanOrEqual(maxY);
    }
    const bottom = PENDULUM.pivot.y + PENDULUM.length + PENDULUM.bobRadius;
    expect(bottom).toBeLessThanOrEqual(maxY);
    expect(GEARS_BOX.x + GEARS_BOX.w).toBeLessThanOrEqual(maxX + 10);
  });

  it('ponteiros mostram a hora real', () => {
    expect(handAngles(new Date(2026, 11, 9, 3, 0, 0))).toEqual({ hour: 90, minute: 0 });
    expect(handAngles(new Date(2026, 11, 9, 15, 30, 0))).toEqual({ hour: 105, minute: 180 });
    expect(handAngles(new Date(2026, 11, 9, 12, 0, 30)).minute).toBeCloseTo(3, 5);
  });

  it('o pêndulo balança dentro da amplitude e passa pelo centro a cada meio período', () => {
    expect(swingAngle(0)).toBeCloseTo(0, 5);
    expect(swingAngle(PENDULUM.period / 4)).toBeCloseTo(PENDULUM.amplitude, 5);
    expect(swingAngle(PENDULUM.period / 2)).toBeCloseTo(0, 5);
    for (let t = 0; t < 4; t += 0.13)
      expect(Math.abs(swingAngle(t))).toBeLessThanOrEqual(PENDULUM.amplitude + 1e-9);
  });

  it('as malhas são válidas e cada peça tem matriz finita', () => {
    const parts = buildGears();
    expect(parts.length).toBeGreaterThan(20);
    const pose = { wheel: 40, swing: 5, hour: 100, minute: 200 };
    for (const part of parts) {
      expect(part.mesh.positions.length).toBeGreaterThan(0);
      expect(part.mesh.positions.length % 9).toBe(0);
      expect(part.mesh.normals.length).toBe(part.mesh.positions.length);
      expect([...part.mesh.positions].every(Number.isFinite)).toBe(true);
      expect([...partMatrix(part, pose)].every(Number.isFinite)).toBe(true);
    }
  });

  it('a câmera acompanha a parede que recua para a direita', () => {
    const camera = cameraMatrix();
    const cx = GEARS_BOX.x + GEARS_BOX.w / 2;
    const cy = -(GEARS_BOX.y + GEARS_BOX.h / 2);
    // o que sai da parede (z maior) aparece deslocado para a sala, à direita, e mais perto do olho
    const front = transformPoint(camera, [cx, cy, 40]);
    expect(front[0]).toBeGreaterThan(cx);
    expect(front[2]).toBeGreaterThan(0);
    // o lado direito do conjunto fica mais longe que o esquerdo
    const left = transformPoint(camera, [GEARS_BOX.x, cy, 0]);
    const right = transformPoint(camera, [GEARS_BOX.x + GEARS_BOX.w, cy, 0]);
    expect(right[2]).toBeLessThan(left[2]);
    // a escala parte do centro do conjunto: ele não sai de onde a pintura o pôs
    expect(EYE.x).toBe(cx);
  });
});
