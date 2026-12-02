import { defineComponent, nextTick, ref } from 'vue';
import { mount } from '@vue/test-utils';
import { describe, it, expect, vi } from 'vitest';
import { clampPan, rubberBand, stepInertia, useHallPan } from '~/features/hall/composables/useHallPan';

describe('useHallPan', () => {
  it('prende a câmera aos limites', () => {
    expect(clampPan(-10, 0, 100)).toBe(0);
    expect(clampPan(50, 0, 100)).toBe(50);
    expect(clampPan(140, 0, 100)).toBe(100);
  });

  it('elástico nas bordas: só uma fração do excesso passa', () => {
    expect(rubberBand(50, 0, 100)).toBe(50);
    expect(rubberBand(-100, 0, 100)).toBeCloseTo(-35);
    expect(rubberBand(200, 0, 100)).toBeCloseTo(135);
  });

  it('inércia desacelera até parar dentro dos limites', () => {
    let s = { pan: 50, v: 1, done: false };
    let steps = 0;
    while (!s.done && steps < 2000) {
      s = stepInertia(s, 16, 0, 1000);
      steps++;
    }
    expect(s.done).toBe(true);
    expect(s.pan).toBeGreaterThan(200); // andou bastante com o impulso
    expect(s.pan).toBeLessThanOrEqual(1000);
  });

  it('quem passa da borda volta para dentro e para exatamente no limite', () => {
    let s = { pan: 980, v: 2, done: false };
    let maxPan = 0;
    for (let i = 0; i < 2000 && !s.done; i++) {
      s = stepInertia(s, 16, 0, 1000);
      maxPan = Math.max(maxPan, s.pan);
    }
    expect(maxPan).toBeGreaterThan(1000); // passou um pouco (elástico)
    expect(s.done).toBe(true);
    expect(s.pan).toBe(1000);
  });

  it('resolve o deslocamento interrompido por uma mudança de limites', async () => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn(() => 1),
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    const bounds = ref({ min: 0, max: 100, start: 0 });
    const surface = ref<HTMLElement | null>(null);
    const camera = ref<HTMLElement | null>(null);
    let panTo!: ReturnType<typeof useHallPan>['panTo'];
    const wrapper = mount(
      defineComponent({
        setup() {
          panTo = useHallPan({ surface, camera, bounds }).panTo;
          return () => null;
        },
      }),
    );

    try {
      const movement = panTo(80, 380);
      bounds.value = { min: 0, max: 200, start: 0 };
      await nextTick();

      await expect(movement).resolves.toBeUndefined();
    } finally {
      wrapper.unmount();
      vi.unstubAllGlobals();
    }
  });
});
