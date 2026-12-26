import { mount } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import GuildCalendarDoor from '~/features/hall/components/GuildCalendarDoor.vue';
import GuildDiegeticHotspots from '~/features/hall/components/GuildDiegeticHotspots.vue';

const sounds = {
  playDoorOpenSound: vi.fn(),
  playDoorCloseSound: vi.fn(),
  playCoinsSound: vi.fn(),
  playPennantFlutterSound: vi.fn(),
};
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));
// a porta da Biblioteca importa a arte por caminho público, que o Vitest não resolve
vi.mock('~/features/hall/components/GuildLibraryPortal.vue', () => ({ default: { template: '<i />' } }));

const leafScales = (w: ReturnType<typeof mount>) =>
  w.findAll('.leaf').map((g) => Number(/scale\(([\d.]+) /.exec(g.attributes('transform') ?? '')?.[1]));

describe('porta dupla do mezanino (acesso ao Calendário pelo Saguão)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers({
      toFake: [
        'setTimeout',
        'clearTimeout',
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'performance',
      ],
    });
  });
  afterEach(() => vi.useRealTimers());

  it('opens both leaves while the mezzanine is hovered and closes after', async () => {
    const w = mount(GuildCalendarDoor, { props: { open: false } });
    expect(w.get('svg').attributes('style')).toContain('display: none');

    await w.setProps({ open: true });
    await vi.advanceTimersByTimeAsync(1000);
    expect(leafScales(w)).toEqual([0.2, 0.2]);
    expect(sounds.playDoorOpenSound).toHaveBeenCalledTimes(1);

    await w.setProps({ open: false });
    await vi.advanceTimersByTimeAsync(1000);
    expect(sounds.playDoorCloseSound).toHaveBeenCalledTimes(1);
    expect(w.get('svg').attributes('style')).toContain('display: none');
  });

  it('stays open when the mouse goes from the door to the pennant', async () => {
    const w = mount(GuildCalendarDoor, { props: { open: true } });
    await vi.advanceTimersByTimeAsync(1000);
    await w.setProps({ open: false });
    await vi.advanceTimersByTimeAsync(30);
    await w.setProps({ open: true });
    await vi.advanceTimersByTimeAsync(1000);
    expect(leafScales(w)).toEqual([0.2, 0.2]);
    expect(sounds.playDoorOpenSound).toHaveBeenCalledTimes(1);
    expect(sounds.playDoorCloseSound).not.toHaveBeenCalled();
  });

  it('can be reached with the keyboard and tells where it leads', async () => {
    const w = mount(GuildDiegeticHotspots, { shallow: true });
    const zone = w.get('button.staircase-hotspot-zone');
    await zone.trigger('focus');
    expect(w.emitted('stairsHover')).toHaveLength(1);
    expect(w.emitted('updateTooltip')?.[0]?.[0]).toContain('Calendário');
    await zone.trigger('click');
    expect(w.emitted('stairsClick')).toHaveLength(1);
  });
});
