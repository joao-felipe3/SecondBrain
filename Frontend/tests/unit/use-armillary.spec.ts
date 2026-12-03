import { describe, expect, it } from 'vitest';
import {
  ARMILLARY,
  SPIN,
  buildArmillary,
  identity,
  multiply,
  projectToArt,
  ringBand,
  rotY,
  spinAngle,
  spinSpeed,
  spinTickTimes,
  transformPoint,
} from '~/features/calendar/composables/useArmillary';

describe('matrizes', () => {
  it('rotacionar 360° em Y devolve o mesmo ponto', () => {
    const p = transformPoint(rotY(360), [10, 20, 30]);
    expect(p[0]).toBeCloseTo(10, 4);
    expect(p[1]).toBeCloseTo(20, 4);
    expect(p[2]).toBeCloseTo(30, 4);
  });

  it('multiply aplica a da direita primeiro', () => {
    const p = transformPoint(multiply(rotY(90), identity()), [1, 0, 0]);
    expect(p[2]).toBeCloseTo(-1, 4);
  });
});

describe('geometria da esfera', () => {
  it('as faixas têm normais unitárias e três vértices por triângulo', () => {
    const mesh = ringBand(100, 10, 6, 16);
    expect(mesh.positions.length % 9).toBe(0);
    for (let i = 0; i < mesh.normals.length; i += 3) {
      expect(Math.hypot(mesh.normals[i]!, mesh.normals[i + 1]!, mesh.normals[i + 2]!)).toBeCloseTo(1, 4);
    }
  });

  it('o conjunto tem anéis, globo e haste, e só a haste e as ponteiras ficam parados', () => {
    const parts = buildArmillary();
    const still = parts.filter((p) => !p.spins).map((p) => p.id);
    expect(parts.length).toBeGreaterThanOrEqual(10);
    expect(still.sort()).toEqual(['collar', 'finial-ball', 'finial-tip', 'rod']);
    expect(parts.map((p) => p.id)).toContain('globe');
  });

  it('em repouso, o equador projeta a elipse medida na pintura (largura e achatamento)', () => {
    const equator = buildArmillary().find((p) => p.id === 'equator')!;
    const right = projectToArt(equator.local, [ARMILLARY.equatorRadius, 0, 0]);
    const left = projectToArt(equator.local, [-ARMILLARY.equatorRadius, 0, 0]);
    const front = projectToArt(equator.local, [0, 0, ARMILLARY.equatorRadius]);
    expect(right.x - ARMILLARY.center.x).toBeCloseTo(ARMILLARY.equatorRadius, 0);
    expect(ARMILLARY.center.x - left.x).toBeCloseTo(ARMILLARY.equatorRadius, 0);
    // pela pintura: a ponta da frente fica ~50 px abaixo das esferinhas das pontas
    expect(front.y - right.y).toBeGreaterThan(40);
    expect(front.y - right.y).toBeLessThan(60);
  });

  it('a pose depois de um número inteiro de voltas é a de repouso (erro < 1 px em todas as peças)', () => {
    for (const part of buildArmillary().filter((p) => p.spins)) {
      const rest = projectToArt(part.local, [part.id === 'globe' ? 30 : 100, 20, 40]);
      const landed = projectToArt(multiply(rotY(spinAngle(SPIN.seconds)), part.local), [
        part.id === 'globe' ? 30 : 100,
        20,
        40,
      ]);
      expect(Math.hypot(rest.x - landed.x, rest.y - landed.y), part.id).toBeLessThan(1);
    }
  });
});

describe('inércia do giro', () => {
  it('começa em repouso, só avança e pára exatamente ao fim', () => {
    expect(spinAngle(0)).toBe(0);
    let last = 0;
    for (let t = 0; t <= SPIN.seconds; t += 0.05) {
      const a = spinAngle(t);
      expect(a).toBeGreaterThanOrEqual(last);
      last = a;
    }
    expect(spinAngle(SPIN.seconds)).toBe(SPIN.turns * 360);
    expect(spinAngle(SPIN.seconds + 5)).toBe(SPIN.turns * 360);
  });

  it('a velocidade só diminui e chega a zero', () => {
    let last = Infinity;
    for (let t = 0; t < SPIN.seconds; t += 0.1) {
      const v = spinSpeed(t);
      expect(v).toBeLessThanOrEqual(last + 1e-6);
      last = v;
    }
    expect(spinSpeed(SPIN.seconds)).toBe(0);
  });

  it('os estalos ficam cada vez mais espaçados e acabam antes do fim', () => {
    const times = spinTickTimes();
    expect(times.length).toBeGreaterThan(15);
    const gaps = times.slice(1).map((t, i) => t - times[i]!);
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeGreaterThanOrEqual(gaps[i - 1]! - 1e-9);
    expect(times[times.length - 1]!).toBeLessThan(SPIN.seconds);
  });
});
