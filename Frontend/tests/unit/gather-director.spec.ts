import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { effectScope, ref } from 'vue';
import { CAMERA_FOLLOW, useGatherDirector } from '~/features/adventure/composables/useGatherDirector';

function start(active = true) {
  const on = ref(active);
  const scope = effectScope();
  const director = scope.run(() => useGatherDirector(on))!;
  return { on, scope, ...director };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('Colheita no foco', () => {
  it('o herói anda até a primeira erva, agacha uma vez e a erva vira tufo', () => {
    const d = start();
    expect(d.action.value).toBe('run');
    expect(d.hero.value.x).toBeGreaterThan(0);
    expect(d.spots.value.map((s) => s.stage)).toEqual([2, 2, 2, 2]);

    vi.advanceTimersByTime(d.walkMs.value);
    expect(d.action.value).toBe('gather');
    expect(d.flip.value).toBe(false);

    vi.advanceTimersByTime(700);
    expect(d.spots.value[0]!.stage).toBe(0);
    expect(d.picked.value).toMatchObject({ n: 1, spot: 0 });
    d.scope.stop();
  });

  it('depois de colher, olha a moita e segue para a próxima erva', () => {
    const d = start();
    vi.advanceTimersByTime(900 + 1170);
    expect(d.action.value).toBe('idle');
    vi.advanceTimersByTime(1100);
    expect(d.action.value).toBe('run');
    expect(d.picked.value?.spot).toBe(0);
    d.scope.stop();
  });

  it('a erva colhida brota de novo: tufo, broto e erva', () => {
    const d = start();
    vi.advanceTimersByTime(900 + 620);
    const first = d.spots.value[0]!;
    expect(first.stage).toBe(0);
    vi.advanceTimersByTime(3500);
    expect(first.stage).toBe(1);
    vi.advanceTimersByTime(4000);
    expect(first.stage).toBe(2);
    d.scope.stop();
  });

  it('o foco interrompido para tudo e devolve o herói ao lugar dele', () => {
    const d = start();
    vi.advanceTimersByTime(2500);
    d.on.value = false;
    return Promise.resolve().then(() => {
      expect(d.action.value).toBe('idle');
      expect(d.hero.value).toEqual({ x: 0, y: 0 });
      const before = d.picked.value;
      vi.advanceTimersByTime(20_000);
      expect(d.picked.value).toBe(before);
      d.scope.stop();
    });
  });

  it('ao voltar para a primeira erva, o herói se vira para o lado em que anda', () => {
    const d = start();
    for (let i = 0; i < 4; i++) vi.advanceTimersByTime(7000);
    const flips: boolean[] = [];
    for (let i = 0; i < 40; i++) {
      vi.advanceTimersByTime(250);
      flips.push(d.flip.value);
    }
    expect(flips).toContain(true);
    d.scope.stop();
  });

  it('a câmera acompanha parte da caminhada, para o chão passar por trás do herói', () => {
    const d = start();
    vi.advanceTimersByTime(4000);
    expect(d.cam.value).toBeCloseTo(d.hero.value.x * CAMERA_FOLLOW);
    expect(d.cam.value).toBeGreaterThan(0);
    expect(d.cam.value).toBeLessThan(d.hero.value.x);
    d.scope.stop();
  });
});
