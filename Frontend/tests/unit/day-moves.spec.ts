import { describe, expect, it } from 'vitest';
import {
  insertChip,
  listsOf,
  nextFive,
  rescheduleFrom,
  windowsFrom,
} from '~/composables/utils/dayMoves';
import { dropOf } from '~/features/day/composables/vDaySortable';
import { allocateDay, type DayChip, type DayWindow } from '~/composables/utils/dayAllocation';
import { nowState } from '~/composables/utils/dayNow';

const windows: DayWindow[] = [
  { start: 540, end: 660, minutes: 120, fit: 'maker' },
  { start: 700, end: 720, minutes: 20, fit: 'manager' },
  { start: 800, end: 920, minutes: 120, fit: 'maker' },
];
const chip = (id: string, minutes = 60, extra: Partial<DayChip> = {}): DayChip => ({
  id,
  name: id,
  minutes,
  ...extra,
});
const chips = [chip('a'), chip('b'), chip('c'), chip('d'), chip('curta', 20)];

describe('insertChip', () => {
  it('reordena dentro da janela', () => {
    const result = insertChip(windows, chips, { a: 0, b: 0 }, 'b', 0, 0)!;
    expect(listsOf(windows, result.assignments)[0]).toEqual(['b', 'a']);
    expect(result.pushed).toEqual([]);
  });

  it('janela cheia: a escolhida fica e a do fim passa para a próxima em que entra', () => {
    const result = insertChip(windows, chips, { a: 0, b: 0 }, 'c', 0, 0)!;
    expect(listsOf(windows, result.assignments)).toEqual([['c', 'a'], [], ['b']]);
    expect(result.pushed).toEqual(['b']);
    expect(result.returned).toEqual([]);
  });

  it('o empurrado vai para o começo da janela seguinte; sem espaço, volta para a bandeja', () => {
    const result = insertChip(windows, chips, { a: 0, b: 0, c: 2, d: 2 }, 'curta', 0, 0)!;
    expect(listsOf(windows, result.assignments)).toEqual([['curta', 'a'], [], ['b', 'c']]);
    expect(result.returned).toEqual(['d']);
  });

  it('recusa o que não entra na janela de jeito nenhum', () => {
    expect(insertChip(windows, chips, {}, 'a', 1)).toBeNull();
    const locked = [chip('x', 30, { notBefore: 750 })];
    expect(insertChip(windows, locked, {}, 'x', 0)).toBeNull();
    expect(insertChip(windows, locked, {}, 'x', 2)).not.toBeNull();
  });
});

describe('janela de 25 min', () => {
  const short: DayWindow[] = [
    { start: 540, end: 565, minutes: 25, fit: 'manager' },
    { start: 800, end: 920, minutes: 120, fit: 'maker' },
  ];
  const quests = [chip('x', 30), chip('y', 30)];

  it('aceita uma missão de um pomodoro, e a segunda empurra a primeira', () => {
    expect(insertChip(short, quests, {}, 'x', 0)!.assignments).toEqual({ x: 0 });
    const result = insertChip(short, quests, { x: 0 }, 'y', 0)!;
    expect(result.assignments).toEqual({ y: 0, x: 1 });
    expect(insertChip(short, [chip('longa', 60)], {}, 'longa', 0)).toBeNull();
  });

  it('ao reorganizar, a missão continua nela', () => {
    expect(rescheduleFrom(short, quests, { x: 0, y: 1 }, 0).assignments).toEqual({ x: 0, y: 1 });
    // passaram 5 min: já não cabe
    expect(rescheduleFrom(short, quests, { x: 0 }, 545).assignments).toEqual({ x: 1 });
  });
});

describe('rescheduleFrom', () => {
  it('refaz na mesma ordem com o tempo que resta e devolve o que não cabe', () => {
    // 10:00: restam 60 min na primeira janela
    const result = rescheduleFrom(windows, chips, { a: 0, b: 0, c: 2, d: 2 }, 600);
    expect(listsOf(windows, result.assignments)).toEqual([['a'], [], ['b', 'c']]);
    expect(result.returned).toEqual(['d']);
  });

  it('no começo do dia não muda nada', () => {
    const placed = { a: 0, b: 0, c: 2 };
    expect(rescheduleFrom(windows, chips, placed, 0)).toMatchObject({ pushed: [], returned: [] });
  });
});

describe('o dia a partir de agora', () => {
  it('corta o que já passou sem mudar a posição das janelas', () => {
    expect(nextFive(801)).toBe(805);
    const from = windowsFrom(windows, 600);
    expect(from.map((w) => [w.start, w.minutes])).toEqual([
      [600, 60],
      [700, 20],
      [800, 120],
    ]);
    expect(windowsFrom(windows, 730)[0]).toMatchObject({ start: 660, minutes: 0 });
    expect(windowsFrom(windows, null)).toBe(windows);
  });
});

describe('ordem e preparo', () => {
  it('"Distribuir dia" não embaralha o que já está nas janelas', () => {
    const { assignments } = allocateDay(windows, chips, 600, { b: 0, a: 0 });
    expect(listsOf(windows, assignments)[0]).toEqual(['b', 'a']);
  });

  it('no "agora": a ordem da janela manda, e o preparo vem antes do resto do plano', () => {
    const prepared = [chip('plano'), chip('preparo', 60, { stackedAt: 500 }), chip('x'), chip('y')];
    const state = nowState(540, windows, [], prepared, { y: 0, x: 0 });
    expect(state.quests.map((c) => c.id)).toEqual(['y', 'x', 'preparo', 'plano']);
  });
});

describe('soltar', () => {
  it('lê a janela de destino e a posição; a bandeja é "tirar da janela"', () => {
    const item = document.createElement('div');
    item.dataset.chip = 'a';
    const to = document.createElement('div');
    to.dataset.zone = '2';
    expect(dropOf({ item, to, newDraggableIndex: 1 })).toEqual({ chipId: 'a', to: 2, position: 1 });
    to.dataset.zone = 'tray';
    expect(dropOf({ item, to, newDraggableIndex: undefined }).to).toBeNull();
  });
});
