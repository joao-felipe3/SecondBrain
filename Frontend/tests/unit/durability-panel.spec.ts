import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import DurabilityPanel from '~/features/durability/components/DurabilityPanel.vue';
import type { DurabilityState } from '~/composables/useDurability';

const baseState: DurabilityState = {
  enabled: true,
  value: 75,
  pillars: {
    sleep: { value: 85, calibrating: false, daysWithData: 4 },
    food: { value: 70, calibrating: true, daysWithData: 1 },
    order: { value: 70, calibrating: false, daysWithData: 3 },
  },
  damaged: false,
  bypassToday: false,
  sleepAnsweredToday: false,
  debt: null,
  holdsHeavy: false,
  noDataDays: null,
};

describe('DurabilityPanel', () => {
  it('renders 3 medallions and morning sleep check-in when not answered today', () => {
    const w = mount(DurabilityPanel, { props: { state: baseState } });
    expect(w.findAll('.medallion')).toHaveLength(3);
    expect(w.text()).toContain('Armadura da base: 75%');
    expect(w.text()).toContain('Como foi seu sono?');
    expect(w.find('.gem-fill.is-sleep').attributes('style')).toContain('height: 85%');
  });

  it('emits sleep answer and hides check-in when sleepAnsweredToday is true', async () => {
    const w = mount(DurabilityPanel, { props: { state: baseState } });
    const btns = w.findAll('.sleep-checkin button');
    await btns[0]!.trigger('click');
    expect(w.emitted('sleep')).toEqual([['good']]);

    const wDone = mount(DurabilityPanel, {
      props: { state: { ...baseState, sleepAnsweredToday: true } },
    });
    expect(wDone.find('.sleep-checkin').exists()).toBe(false);
  });

  it('shows damaged warning, bypass button, and maintenance debt when below 40', async () => {
    const damaged: DurabilityState = {
      ...baseState,
      value: 32,
      damaged: true,
      debt: {
        weakestPillars: ['sleep', 'order'],
        suggestions: [{ taskId: null, pillar: 'sleep', title: 'Deitar 30 min mais cedo' }],
      },
    };
    const w = mount(DurabilityPanel, { props: { state: damaged } });
    expect(w.classes()).toContain('is-damaged');
    expect(w.text()).toContain('Armadura avariada');
    expect(w.text()).toContain('Dívida de manutenção');
    expect(w.text()).toContain('Deitar 30 min mais cedo');

    await w.find('.is-bypass').trigger('click');
    expect(w.emitted('bypass')).toHaveLength(1);
  });

  it('shows no-data reminder when noDataDays is present', () => {
    const w = mount(DurabilityPanel, {
      props: { state: { ...baseState, noDataDays: 3 } },
    });
    expect(w.text()).toContain('Sem dados há 3 dias');
  });

  it('does not render when disabled', () => {
    const w = mount(DurabilityPanel, {
      props: { state: { ...baseState, enabled: false } },
    });
    expect(w.find('.durability-panel').exists()).toBe(false);
  });
});
