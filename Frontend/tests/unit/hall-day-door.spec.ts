import { mount } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import GuildDayDoorPortal from '~/features/hall/components/GuildDayDoorPortal.vue';

const sounds = { playDoorOpenSound: vi.fn(), playDoorCloseSound: vi.fn() };
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => sounds }));

describe('porta do mezanino (acesso ao /day pelo Saguão)', () => {
  beforeEach(() => vi.clearAllMocks());

  it('opens on hover with a tooltip, emits click and closes on leave', async () => {
    const w = mount(GuildDayDoorPortal);
    const button = w.get('button');

    await button.trigger('mouseenter');
    expect(w.get('.day-door').classes()).toContain('is-open');
    expect(w.emitted('updateTooltip')?.[0]?.[0]).toContain('Gabinete do Dia');
    expect(sounds.playDoorOpenSound).toHaveBeenCalled();

    await button.trigger('click');
    expect(w.emitted('click')).toHaveLength(1);

    await button.trigger('mouseleave');
    expect(w.get('.day-door').classes()).not.toContain('is-open');
    expect(sounds.playDoorCloseSound).toHaveBeenCalled();
  });

  it('stays open and ignores clicks during the camera transition', () => {
    const w = mount(GuildDayDoorPortal, { props: { forceOpen: true, isTransitioning: true } });
    expect(w.get('.day-door').classes()).toContain('is-open');
    expect(w.get('button').attributes('disabled')).toBeDefined();
  });
});
