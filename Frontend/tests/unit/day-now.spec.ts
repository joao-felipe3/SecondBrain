import { describe, expect, it } from 'vitest';
import { nowState } from '~/composables/utils/dayNow';
import type { DayChip, DayWindow } from '~/composables/utils/dayAllocation';

const windows: DayWindow[] = [
  { start: 735, end: 750, minutes: 15, fit: 'manager' },
  { start: 810, end: 1080, minutes: 270, fit: 'maker' },
];
const fixed = [
  { name: 'Aula', start: 450, end: 720 },
  { name: 'Chegar em casa', start: 1080, end: 1095 },
];
const chip = (id: string, minutes = 60, extra: Partial<DayChip> = {}): DayChip => ({
  id,
  name: id,
  minutes,
  ...extra,
});
const ids = (list: DayChip[]) => list.map((c) => c.id);

describe('nowState', () => {
  it('na janela livre: minutos que restam, e primeiro o que foi posto nela', () => {
    const state = nowState(820, windows, fixed, [chip('a'), chip('b')], { b: 1 });
    expect(state).toMatchObject({ phase: 'free', minutesLeft: 260 });
    expect(state.next?.name).toBe('Chegar em casa');
    expect(ids(state.quests)).toEqual(['b', 'a']);
  });

  it('ocupado: pula a brecha curta e aponta para a próxima janela de trabalho', () => {
    const state = nowState(540, windows, fixed, [chip('a')], {});
    expect(state).toMatchObject({ phase: 'busy', minutesLeft: 270 });
    expect(state.block?.name).toBe('Aula');
    expect(state.window?.start).toBe(810);
  });

  it('o que não cabe vai para o fim, e a ficha presa a âncora futura fica fora', () => {
    const chips = [chip('longa', 60), chip('curta', 10), chip('presa', 10, { notBefore: 750 })];
    expect(ids(nowState(735, windows, fixed, chips, {}).quests)).toEqual(['curta', 'longa']);
  });

  it('sem janela pela frente, o dia acabou', () => {
    expect(nowState(1400, windows, fixed, [chip('a')], {})).toMatchObject({
      phase: 'over',
      quests: [],
    });
  });
});
