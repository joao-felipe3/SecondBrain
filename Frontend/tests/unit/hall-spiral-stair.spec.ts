import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuildSpiralStairPortal from '~/features/hall/components/GuildSpiralStairPortal.vue';

const sounds = { playTorchLightSound: vi.fn() };
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));

describe('escada em caracol (acesso à Evolução pelo Saguão)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  });
  afterEach(() => vi.useRealTimers());

  const opacities = (w: ReturnType<typeof mount>, what: string) =>
    w.findAll<HTMLElement>(what).map((part) => Number(part.element.style.opacity));
  const flames = (w: ReturnType<typeof mount>) => opacities(w, '.lamp.is-lit');

  it('lights the lanterns from the bottom up on hover and puts them out on leave', async () => {
    const w = mount(GuildSpiralStairPortal);
    const button = w.get('button');
    expect(flames(w).every((flame) => flame === 0)).toBe(true);

    await button.trigger('mouseenter');
    expect(w.emitted('updateTooltip')?.[0]?.[0]).toContain('Evolução');
    expect(sounds.playTorchLightSound).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(700);
    expect(flames(w).at(0)).toBe(1);
    expect(flames(w).at(-1)).toBe(0);
    // a madeira em volta clareia junto com o lampião dela, nunca antes
    expect(opacities(w, '.light')).toEqual(flames(w));
    await vi.advanceTimersByTimeAsync(1400);
    expect(flames(w).every((flame) => flame > 0.99)).toBe(true);

    await button.trigger('mouseleave');
    expect(w.emitted('updateTooltip')?.at(-1)).toEqual([null]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(flames(w).every((flame) => flame === 0)).toBe(true);
  });

  it('swings the lanterns while someone climbs and lets them come to rest', async () => {
    const w = mount(GuildSpiralStairPortal);
    const turn = () => w.get<HTMLElement>('.lantern').element.style.transform;
    await w.get('button').trigger('mouseenter');
    await vi.advanceTimersByTimeAsync(300);
    expect(turn()).not.toBe('rotate(0.00deg)');
    await w.get('button').trigger('mouseleave');
    await vi.advanceTimersByTimeAsync(12_000);
    expect(turn()).toBe('rotate(0.00deg)');
    expect(vi.getTimerCount()).toBe(0);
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
