import { describe, expect, it } from 'vitest';
import sprites from '~/features/calendar/data/calendar-sprites.json';
import {
  FLIP_SECONDS,
  FLOW_SECONDS,
  createSand,
  halfWidths,
} from '~/features/calendar/composables/useHourglassSand';

const hg = sprites.hourglass;
const shape = {
  polygon: hg.glass as number[][],
  centerX: hg.centerX,
  neckY: hg.neckY,
  glassTop: hg.glassTop,
  glassBottom: hg.glassBottom,
};
const center = [hg.center[0]!, hg.center[1]!] as const;
const make = () => createSand(shape, center);
const run = (sim: ReturnType<typeof make>, seconds: number, dt = 1 / 60) => {
  for (let t = 0; t < seconds; t += dt) sim.step(dt);
};

describe('vidro', () => {
  it('é simétrico em torno do gargalo e mais fino nele', () => {
    const half = halfWidths({
      polygon: hg.glass as number[][],
      centerX: hg.centerX,
      neckY: hg.neckY,
      glassTop: hg.glassTop,
      glassBottom: hg.glassBottom,
    });
    const first = Math.floor(hg.glassTop);
    const at = (y: number) => half[Math.round(y) - first]!;
    expect(at(hg.neckY)).toBeLessThan(at(hg.glassTop + 6));
    expect(at(hg.neckY)).toBeLessThan(at(hg.glassBottom - 6));
    expect(Math.abs(at(hg.neckY - 20) - at(hg.neckY + 20))).toBeLessThan(6);
  });
});

describe('areia', () => {
  it('começa parada, como na pintura, com areia em cima e embaixo', () => {
    const v = make().view();
    expect(v.phase).toBe('idle');
    expect(v.top).toBeGreaterThan(0);
    expect(v.bottom).toBeGreaterThan(0);
    expect(v.streaming).toBe(false);
  });

  it('conserva o total em todos os momentos', () => {
    const sim = make();
    sim.flip();
    for (let t = 0; t < FLIP_SECONDS + FLOW_SECONDS + 2; t += 1 / 30) {
      sim.step(1 / 30);
      const v = sim.view();
      expect(v.top + v.bottom).toBeCloseTo(sim.total, 5);
      expect(v.top).toBeGreaterThanOrEqual(0);
      expect(v.bottom).toBeGreaterThanOrEqual(0);
    }
  });

  it('virar troca o que está em cima e embaixo, e só depois começa o fio', () => {
    const sim = make();
    const before = sim.view();
    expect(sim.flip()).toBe(true);
    expect(sim.flip()).toBe(false); // virando: o segundo clique é ignorado
    run(sim, FLIP_SECONDS * 0.2);
    expect(sim.view().streaming).toBe(false);
    run(sim, FLIP_SECONDS);
    const after = sim.view();
    expect(after.phase).toBe('running');
    // a virada acaba antes do fim do `run`: só escoou um pouco desde então
    expect(after.top).toBeLessThanOrEqual(before.bottom);
    expect(before.bottom - after.top).toBeLessThan(sim.flow * 0.5);
    expect(after.bottom).toBeLessThan(sim.total);
  });

  it('o fluxo é constante: o total passa para baixo em cerca de 36 s', () => {
    const sim = make();
    sim.flip();
    run(sim, FLIP_SECONDS + 0.05);
    const start = sim.view().top;
    run(sim, 10);
    const lost = start - sim.view().top;
    expect(lost).toBeCloseTo(sim.flow * 10, 0);
    run(sim, FLOW_SECONDS + 1);
    const end = sim.view();
    expect(end.phase).toBe('done');
    expect(end.top).toBe(0);
    expect(end.bottom).toBeCloseTo(sim.total, 5);
  });

  it('o nível de cima desce e o vértice do monte de baixo sobe enquanto escoa', () => {
    const sim = make();
    sim.flip();
    run(sim, FLIP_SECONDS + 0.05);
    const a = sim.view();
    run(sim, 12);
    const b = sim.view();
    expect(b.topLevel).toBeGreaterThan(a.topLevel);
    expect(b.apex).toBeLessThan(a.apex);
  });

  it('os grãos caem do gargalo, nunca saem do vidro e somem ao chegar ao monte', () => {
    const sim = make();
    sim.flip();
    run(sim, FLIP_SECONDS + 3);
    const { grains, geo } = sim.view();
    expect(grains.length).toBeGreaterThan(5);
    for (const g of grains) {
      expect(g.y).toBeGreaterThanOrEqual(geo.shape.neckY - 1);
      expect(g.y).toBeLessThanOrEqual(geo.shape.glassBottom);
      expect(Math.abs(g.x - geo.shape.centerX)).toBeLessThan(geo.hw(g.y) + 1);
    }
    run(sim, FLOW_SECONDS + 3);
    expect(sim.view().grains).toHaveLength(0);
    expect(sim.busy()).toBe(false);
  });

  it('virar no meio do fluxo devolve a areia de baixo para cima', () => {
    const sim = make();
    sim.flip();
    run(sim, FLIP_SECONDS + 20);
    const mid = sim.view();
    sim.flip();
    run(sim, FLIP_SECONDS + 0.05);
    const turned = sim.view();
    expect(turned.top).toBeLessThanOrEqual(mid.bottom);
    expect(mid.bottom - turned.top).toBeLessThan(sim.flow * 0.5);
    expect(turned.phase).toBe('running');
  });
});

describe('conjunto girado', () => {
  it('o vidro girado 180° troca as câmaras de lugar em torno do centro', () => {
    const sim = make();
    const [a, b] = sim.geos;
    expect(b!.shape.neckY).toBeCloseTo(2 * center[1] - a!.shape.neckY, 5);
    expect(b!.shape.glassTop).toBeCloseTo(2 * center[1] - a!.shape.glassBottom, 5);
    expect(b!.shape.centerX).toBeCloseTo(2 * center[0] - a!.shape.centerX, 5);
    // a largura do vidro numa linha é a da linha espelhada na original
    expect(b!.hw(b!.shape.neckY - 10)).toBeCloseTo(a!.hw(a!.shape.neckY + 10), 0);
  });

  it('o ângulo só cresce: 0, depois 180 a cada virada, sem voltar atrás', () => {
    const sim = make();
    expect(sim.view().angle).toBe(0);
    sim.flip();
    let last = 0;
    for (let t = 0; t < FLIP_SECONDS + 0.2; t += 1 / 60) {
      sim.step(1 / 60);
      const angle = sim.view().angle;
      expect(angle).toBeGreaterThanOrEqual(last);
      last = angle;
    }
    expect(sim.view().angle).toBe(180);
    run(sim, 5);
    sim.flip();
    run(sim, FLIP_SECONDS + 0.1);
    expect(sim.view().angle).toBe(360);
  });

  it('durante a virada a areia antiga gira com o vidro e a nova vale desde o começo', () => {
    const sim = make();
    const before = sim.view();
    sim.flip();
    run(sim, FLIP_SECONDS * 0.3);
    const v = sim.view();
    expect(v.old).not.toBeNull();
    expect(v.old!.geo).toBe(before.geo);
    expect(v.geo).not.toBe(before.geo);
    expect(v.base).toBe(0);
    expect(v.lift).toBeGreaterThan(0.5);
    expect(v.settle).toBeLessThan(0.1);
    // a antiga é o que havia; a nova já tem os lados trocados
    expect(v.old!.top).toBeCloseTo(before.top, 5);
    expect(v.top).toBeCloseTo(before.bottom, 5);
    run(sim, FLIP_SECONDS);
    const done = sim.view();
    expect(done.old).toBeNull();
    expect(done.settle).toBe(1);
    expect(done.lift).toBe(0);
  });
});
