import { describe, expect, it } from 'vitest';
import { dayRange, doneBlocks, doneByEntry, doneMinutes } from '~/composables/utils/dayDone';

const at = (h: number, m: number) => new Date(2026, 11, 10, h, m).toISOString();
const session = (h: number, m: number, minutes: number, extra: object = {}) => ({
  kind: 'focus',
  taskId: 'a',
  startedAt: at(h, m),
  actualSeconds: minutes * 60,
  ...extra,
});

describe('planejado × feito', () => {
  it('só foco conta, e pomodoros seguidos da mesma tarefa viram um bloco', () => {
    const blocks = doneBlocks([
      session(14, 0, 25),
      session(13, 30, 25),
      session(13, 56, 4, { kind: 'short-break' }),
      session(15, 0, 25),
      session(15, 30, 0.5),
      session(16, 0, 10, { taskId: 'b', kind: 'maker' }),
    ]);
    expect(blocks).toEqual([
      { taskId: 'a', start: 810, minutes: 50 },
      { taskId: 'a', start: 900, minutes: 25 },
      { taskId: 'b', start: 960, minutes: 10 },
    ]);
    expect(doneMinutes(blocks)).toBe(85);
  });

  it('resposta que não é lista não quebra', () => {
    expect(doneBlocks({})).toEqual([]);
  });

  it('cada bloco aparece na última entrada que começou antes dele', () => {
    const block = (start: number) => ({ taskId: null, start, minutes: 10 });
    const out = doneByEntry([420, 540, 720], [block(300), block(540), block(800)]);
    expect(out.map((list) => list.map((b) => b.start))).toEqual([[300], [540], [800]]);
  });

  it('o intervalo cobre o dia local inteiro', () => {
    const { from, to } = dayRange('2026-12-10');
    expect(new Date(from).getHours()).toBe(0);
    expect(new Date(to).getHours()).toBe(23);
    expect(new Date(to).getDate()).toBe(10);
  });
});
