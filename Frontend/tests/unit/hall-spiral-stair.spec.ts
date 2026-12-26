import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuildSpiralStairPortal from '~/features/hall/components/GuildSpiralStairPortal.vue';

const sounds = { playTorchLightSound: vi.fn() };
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));
// o jsdom não desenha em canvas; as contas dos cristais têm teste próprio (hall-crystal-ascent.spec.ts)
vi.mock('~/features/hall/composables/useCrystalAscent', () => ({ useCrystalAscent: vi.fn() }));

describe('escada em caracol (acesso à Evolução pelo Saguão)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  });
  afterEach(() => vi.useRealTimers());

  const light = (w: ReturnType<typeof mount>) => w.get('.light:not(.front)').attributes('style') ?? '';

  it('sends the light up the steps on hover and takes it back on leave', async () => {
    const w = mount(GuildSpiralStairPortal);
    const button = w.get('button');
    expect(light(w)).toContain('display: none');

    await button.trigger('mouseenter');
    expect(w.emitted('updateTooltip')?.[0]?.[0]).toContain('Evolução');
    expect(sounds.playTorchLightSound).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(500);
    expect(w.get('.crystals').attributes('style')).not.toContain('display: none');
    expect(w.get('.front').attributes('style')).not.toContain('display: none');
    await vi.advanceTimersByTimeAsync(1000);
    expect(light(w)).toMatch(/--reach: 1(;|$)/);
    expect(w.get('.front').attributes('style')).toContain('display: none');

    await button.trigger('mouseleave');
    expect(w.emitted('updateTooltip')?.at(-1)).toEqual([null]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(light(w)).toContain('display: none');
  });

  it('works with the keyboard and ignores clicks during the camera transition', async () => {
    const w = mount(GuildSpiralStairPortal);
    await w.get('button').trigger('focus');
    expect(w.get('.spiral-stair').classes()).toContain('is-open');
    await w.get('button').trigger('click');
    expect(w.emitted('click')).toHaveLength(1);
    await w.setProps({ isTransitioning: true });
    expect(w.get('button').attributes('disabled')).toBeDefined();
  });
});
