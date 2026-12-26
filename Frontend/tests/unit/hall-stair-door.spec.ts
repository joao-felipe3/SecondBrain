import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuildStairDoorPortal from '~/features/hall/components/GuildStairDoorPortal.vue';

const sounds = { playDoorOpenSound: vi.fn(), playDoorCloseSound: vi.fn() };
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));

/** Relógio de quadros na mão: `play(ms)` entrega o próximo quadro nesse instante. */
let frames: FrameRequestCallback[] = [];
const play = async (...times: number[]) => {
  for (const time of times) for (const frame of frames.splice(0)) frame(time);
  await Promise.resolve();
};
const leafScale = (w: ReturnType<typeof mount>) =>
  Number(/scale\(([\d.]+) /.exec(w.get('g[transform]').attributes('transform') ?? '')?.[1]);

describe('porta no alto da escada (acesso ao Salão de Crônicas pelo Saguão)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    frames = [];
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => frames.push(cb));
    vi.stubGlobal('cancelAnimationFrame', () => (frames = []));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('swings open on hover, tells where it leads and closes on leave', async () => {
    const w = mount(GuildStairDoorPortal);
    const button = w.get('button');
    expect(w.get('svg').attributes('style')).toContain('display: none');

    await button.trigger('mouseenter');
    expect(w.emitted('updateTooltip')?.[0]?.[0]).toContain('Salão de Crônicas');
    expect(sounds.playDoorOpenSound).toHaveBeenCalledTimes(1);
    await play(0, 200);
    const halfway = leafScale(w);
    await play(600);
    expect(halfway).toBeLessThan(1);
    expect(leafScale(w)).toBeCloseTo(0.26);
    expect(w.get('svg').attributes('style')).not.toContain('display: none');

    await button.trigger('mouseleave');
    expect(sounds.playDoorCloseSound).toHaveBeenCalledTimes(1);
    expect(w.emitted('updateTooltip')?.at(-1)).toEqual([null]);
    await play(1000, 1400);
    expect(w.get('svg').attributes('style')).toContain('display: none');
  });

  it('opens with the keyboard focus too and emits the click', async () => {
    const w = mount(GuildStairDoorPortal);
    await w.get('button').trigger('focus');
    expect(w.get('.stair-door').classes()).toContain('is-open');
    await w.get('button').trigger('click');
    expect(w.emitted('click')).toHaveLength(1);
  });

  it('stays open and ignores clicks during the camera transition', async () => {
    const w = mount(GuildStairDoorPortal, { props: { forceOpen: true, isTransitioning: true } });
    await play(0, 600);
    expect(leafScale(w)).toBeCloseTo(0.26);
    expect(w.get('button').attributes('disabled')).toBeDefined();
  });
});
