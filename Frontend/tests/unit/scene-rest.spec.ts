import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { mount } from '@vue/test-utils';
import { FRAME_REST_MS, restedFrame } from '~/composables/scene/restedFrame';
import { createHallFrameScheduler } from '~/features/hall/composables/useHallFrameScheduler';
import GuildVfxLayer from '~/features/hall/components/GuildVfxLayer.vue';

describe('cenas em repouso gastam menos', () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    vi.useFakeTimers();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('o próximo quadro só é pedido depois do descanso, e dá para cancelar antes', () => {
    const draw = vi.fn();
    restedFrame(draw);
    vi.advanceTimersByTime(FRAME_REST_MS - 1);
    expect(frames).toHaveLength(0);
    vi.advanceTimersByTime(1);
    expect(frames).toEqual([draw]);

    const cancel = restedFrame(draw);
    cancel();
    vi.advanceTimersByTime(FRAME_REST_MS * 2);
    expect(frames).toHaveLength(1);
  });

  it('as marionetes do Saguão descansam entre dois quadros e param quando ninguém ouve', () => {
    const scheduler = createHallFrameScheduler({
      compact: () => false,
      hidden: () => false,
      restMs: FRAME_REST_MS,
    });
    const draw = vi.fn();
    const off = scheduler.subscribe(draw);
    frames.pop()!(100);
    expect(draw).toHaveBeenCalledTimes(1);
    expect(frames).toHaveLength(0);
    // outra marionete que chega no descanso não abre um segundo laço
    const offLate = scheduler.subscribe(vi.fn());
    expect(frames).toHaveLength(0);
    vi.advanceTimersByTime(FRAME_REST_MS);
    expect(frames).toHaveLength(1);
    frames.pop()!(134);
    expect(draw).toHaveBeenCalledTimes(2);
    off();
    offLate();
    vi.advanceTimersByTime(FRAME_REST_MS * 2);
    expect(frames).toHaveLength(0);
    scheduler.dispose();
  });

  it('a chama cuja luz saiu da janela para, e volta quando reaparece', () => {
    let notify: (entries: Array<{ target: Element; isIntersecting: boolean }>) => void = () => {};
    const observed: Element[] = [];
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: typeof notify) {
          notify = callback;
        }
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
      },
    );
    const wrapper = mount(GuildVfxLayer);
    expect(observed).toHaveLength(wrapper.findAll('.torch-container').length);
    const target = observed[0]!;
    notify([{ target, isIntersecting: false }]);
    expect(wrapper.findAll('.is-offscreen')).toHaveLength(1);
    notify([{ target, isIntersecting: true }]);
    expect(wrapper.findAll('.is-offscreen')).toHaveLength(0);
    wrapper.unmount();
  });
});

/** `filter` no halo e `background-position` na chama fazem a sala inteira ser redesenhada a cada quadro. */
describe('as chamas das salas usam o fogo e o halo em comum', () => {
  it.each([
    'components/scene/SceneFlames.vue',
    'features/calendar/components/CalendarFlames.vue',
    'features/chronicles/components/ChroniclesFlames.vue',
    'features/day/components/DayFlames.vue',
    'features/projects/components/LibraryLights.vue',
    'features/shop/components/ShopAmbient.vue',
    'features/tasks/components/page/MuralFlames.vue',
  ])('%s', (path) => {
    const source = readFileSync(resolve(process.cwd(), path), 'utf-8');
    expect(source).toContain('~/assets/css/fire-strip.css');
    expect(source).toContain('~/assets/css/flame-glow.css');
    expect(source).not.toMatch(/background-position|\.flame-glow \{[^}]*filter:/);
  });
});
