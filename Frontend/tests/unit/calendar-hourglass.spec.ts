import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';
import CalendarHourglass from '~/components/features/calendar/CalendarHourglass.vue';

const sounds = vi.hoisted(() => ({ playHourglassFlipSound: vi.fn() }));
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));

/** contexto 2D que aceita qualquer chamada (o jsdom não tem canvas) */
const fakeContext = () =>
  new Proxy({} as Record<string, unknown>, {
    get: (target, key) => (key in target ? target[key as string] : () => undefined),
    set: (target, key, value) => ((target[key as string] = value), true),
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => fakeContext() as unknown as CanvasRenderingContext2D,
  );
});

afterEach(() => vi.useRealTimers());

describe('CalendarHourglass', () => {
  const transform = (wrapper: ReturnType<typeof mount>) =>
    (wrapper.find('.hg-body').element as HTMLElement).style.transform;

  it('antes do clique mostra a pintura, reta, com a placa de parede por baixo', () => {
    const wrapper = mount(CalendarHourglass);

    expect(wrapper.find('.hourglass').classes()).not.toContain('is-used');
    expect(wrapper.find('.plate').exists()).toBe(true);
    expect(wrapper.find('.hg-sprite.painted').exists()).toBe(true);
    expect(transform(wrapper)).toContain('rotate(0.00deg)');
  });

  it('um clique vira a ampulheta inteira (moldura, vidro e areia juntos) e troca a pintura pelo vidro limpo', async () => {
    const wrapper = mount(CalendarHourglass);

    await wrapper.find('.hit').trigger('click');
    expect(wrapper.find('.hourglass').classes()).toContain('is-used');
    expect(sounds.playHourglassFlipSound).toHaveBeenCalledTimes(1);
    // frame, vidro e canvas da areia estão no mesmo contêiner, que é o que gira
    const body = wrapper.find('.hg-body');
    expect(body.find('.hg-sprite.clean').exists()).toBe(true);
    expect(body.find('canvas.sand').exists()).toBe(true);

    await vi.advanceTimersByTimeAsync(600);
    const midway = parseFloat(transform(wrapper).match(/rotate\(([\d.]+)deg\)/)![1]!);
    expect(midway).toBeGreaterThan(20);
    expect(midway).toBeLessThan(180);

    await vi.advanceTimersByTimeAsync(800);
    expect(transform(wrapper)).toContain('rotate(180.00deg)');
  });

  it('um segundo clique durante a virada é ignorado; depois dela vira de volta', async () => {
    const wrapper = mount(CalendarHourglass);

    await wrapper.find('.hit').trigger('click');
    await vi.advanceTimersByTimeAsync(300);
    await wrapper.find('.hit').trigger('click');
    expect(sounds.playHourglassFlipSound).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(1200);
    await wrapper.find('.hit').trigger('click');
    expect(sounds.playHourglassFlipSound).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(1400);
    expect(transform(wrapper)).toContain('rotate(360.00deg)');
  });
});
