import { describe, expect, it } from 'vitest';
import type { AnchorDayItem } from '~/features/day/composables/useDay';
import { dayAgenda } from '~/features/day/utils/dayAgenda';

const block = (blockId: string, start: number, end: number, isCommitment?: true) => ({
  blockId,
  name: blockId,
  kind: 'work',
  isAnchor: false,
  isCommitment,
  start,
  end,
});
const window_ = (start: number, end: number) => ({
  start,
  end,
  minutes: end - start,
  fit: 'maker' as const,
});
const anchor = (blockId: string, start: number) =>
  ({
    blockId,
    name: blockId,
    kind: 'meal',
    start,
    end: start + 30,
    stack: [],
  }) as unknown as AnchorDayItem;

describe('dayAgenda', () => {
  it('junta rotina, compromissos, âncoras e janelas na ordem do relógio', () => {
    const list = dayAgenda(
      [block('trabalho', 540, 720), block('dentista', 960, 1020, true), block('almoco', 720, 780)],
      [window_(480, 540), window_(720, 900)],
      [anchor('almoco', 720), anchor('jantar', 1140)],
      () => false,
    );
    expect(list.map((e) => [e.type, e.start])).toEqual([
      ['window', 480],
      ['routine', 540],
      ['anchor', 720],
      ['window', 720],
      ['commitment', 960],
      ['anchor', 1140],
    ]);
  });

  it('a janela que já passou some, a não ser que tenha missão, e o índice é o da rotina', () => {
    const windows = [window_(540, 540), window_(600, 600), window_(660, 720)];
    const list = dayAgenda([], windows, [], (index) => index === 1);
    expect(list.map((e) => (e.type === 'window' ? e.index : -1))).toEqual([1, 2]);
  });
});
