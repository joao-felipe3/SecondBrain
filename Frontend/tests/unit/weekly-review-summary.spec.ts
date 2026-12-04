import { describe, expect, it } from 'vitest';
import {
  barHeights,
  formatHours,
  formatMinutes,
  goalPercent,
  shortDay,
  weekdayLabel,
} from '~/composables/utils/weeklyReviewSummary';

describe('formatMinutes', () => {
  it.each([
    [0, '0 min'],
    [35, '35 min'],
    [60, '1 h'],
    [65, '1 h 05 min'],
    [135, '2 h 15 min'],
    [-5, '0 min'],
    [59.6, '1 h'],
  ])('%s → %s', (minutes, text) => {
    expect(formatMinutes(minutes)).toBe(text);
  });
});

describe('formatHours', () => {
  it('vírgula e no máximo uma casa', () => {
    expect(formatHours(5)).toBe('5 h');
    expect(formatHours(3.5)).toBe('3,5 h');
    expect(formatHours(2.26)).toBe('2,3 h');
    expect(formatHours(0)).toBe('0 h');
  });
});

describe('dias', () => {
  it('dia da semana abreviado e dia/mês', () => {
    expect(weekdayLabel('2026-12-03')).toBe('qui');
    expect(weekdayLabel('2026-12-06')).toBe('dom');
    expect(shortDay('2026-12-03')).toBe('03/12');
  });
});

describe('barHeights e goalPercent', () => {
  const day = (focusMinutes: number) => ({ day: 'x', focusMinutes, tasksDone: 0 });
  it('a barra é proporcional ao melhor dia; semana sem foco fica toda em zero', () => {
    expect(barHeights([day(90), day(45), day(0)])).toEqual([100, 50, 0]);
    expect(barHeights([day(0), day(0)])).toEqual([0, 0]);
    expect(barHeights([])).toEqual([]);
  });

  it('a meta cumprida vai de 0 a 100% (passar da meta não estoura a barra)', () => {
    expect(goalPercent(0.23)).toBe(23);
    expect(goalPercent(1.8)).toBe(100);
    expect(goalPercent(null)).toBe(0);
  });
});
