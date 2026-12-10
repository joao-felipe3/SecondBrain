import { describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import {
  aheadArc,
  dialPoint,
  freeLeft,
  hourAngle,
  minuteAngle,
  shortHours,
} from '~/composables/utils/dayDial';
import DayDial from '~/features/day/components/DayDial.vue';

describe('relógio do dia', () => {
  it('os ponteiros são os de um relógio de 12 horas', () => {
    expect(hourAngle(13 * 60 + 20)).toBe(40);
    expect(minuteAngle(13 * 60 + 20)).toBe(120);
    expect(dialPoint(90, 40)).toEqual({ x: 90, y: 50 });
  });

  it('o aro só mostra o que ainda vem, nas próximas 12 horas', () => {
    expect(aheadArc(420, 700, 800, 38)).toBe('');
    expect(aheadArc(420, 1380, 800, 38)).toContain(' 0 1 1 ');
    expect(aheadArc(800, 860, 800, 38)).toContain(' 0 0 1 ');
    expect(aheadArc(1600, 1700, 800, 38)).toBe('');
  });

  it('livre pela frente conta só o que ainda não passou', () => {
    const windows = [
      { start: 540, end: 600, minutes: 60, fit: 'maker' as const },
      { start: 700, end: 760, minutes: 60, fit: 'maker' as const },
    ];
    expect(freeLeft(windows, 570)).toBe(90);
    expect(freeLeft(windows, 800)).toBe(0);
    expect(shortHours(90)).toBe('1h30');
  });

  it('resume em texto e abre o dia ao tocar', async () => {
    const w = mount(DayDial, {
      props: {
        budget: {
          windows: [{ start: 540, end: 600, minutes: 60, fit: 'maker' }],
          fixed: [],
        } as any,
        done: [{ taskId: null, start: 540, minutes: 25 }],
        minute: 540,
      },
    });
    expect(w.text()).toContain('1h livres hoje');
    expect(w.text()).toContain('25min de foco');
    await w.find('button').trigger('click');
    expect(w.emitted('open')).toHaveLength(1);
  });
});
