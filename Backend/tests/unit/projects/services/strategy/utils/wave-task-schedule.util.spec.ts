import {
  effectiveStartDay,
  spreadTaskDays,
} from '@src/projects/services/strategy/utils/wave-task-schedule.util';

const tasks = (hours: number[]) => hours.map((h, i) => ({ id: `t${i}`, hours: h }));
const days = (map: Map<string, string>) => [...map.values()];

describe('spreadTaskDays', () => {
  it('dias crescentes pelo esforço acumulado, a última no fim da janela', () => {
    const out = days(spreadTaskDays(tasks([2, 2, 2, 2]), '2026-12-14', '2026-12-17'));
    expect(out).toEqual(['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17']);
  });

  it('tarefa grande ocupa mais dias: as pequenas depois dela ficam no fim', () => {
    const out = days(spreadTaskDays(tasks([6, 1, 1]), '2026-12-14', '2026-12-17'));
    expect(out[0]).toBe('2026-12-16');
    expect(out[2]).toBe('2026-12-17');
  });

  it('mais tarefas que dias: dias repetidos, nunca decrescem', () => {
    const out = days(spreadTaskDays(tasks([1, 1, 1, 1, 1, 1]), '2026-12-14', '2026-12-15'));
    expect(out).toEqual([...out].sort());
    expect(out[5]).toBe('2026-12-15');
  });

  it('onda que já acabou: tudo no primeiro dia; lista vazia: nada', () => {
    expect(new Set(days(spreadTaskDays(tasks([1, 1]), '2026-12-20', '2026-12-10')))).toEqual(
      new Set(['2026-12-20']),
    );
    expect(spreadTaskDays([], '2026-12-14', '2026-12-17').size).toBe(0);
  });
});

describe('effectiveStartDay', () => {
  it('nunca antes de hoje nem antes do começo da onda', () => {
    expect(effectiveStartDay(new Date('2026-12-14T12:00:00Z'), new Date(2026, 11, 10, 9))).toBe(
      '2026-12-14',
    );
    expect(effectiveStartDay(new Date('2026-12-14T12:00:00Z'), new Date(2026, 11, 16, 9))).toBe(
      '2026-12-16',
    );
  });
});
