import { describe, expect, it } from 'vitest';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import {
  MINIMAL_TODAY_MAX,
  PLAN_WEIGHTS as W,
  atRisk,
  loadByDay,
  minimalToday,
  remainingPomodoros,
  scoreTask,
  suggestBlocks,
  suggestDay,
  topForToday,
} from '~/composables/utils/dayPlan';
import type { TaskLike } from '~/models/Task';

const TODAY = '2026-12-03'; // quinta-feira
const t = (id: string, day: string | null, extra: Record<string, unknown> = {}): TaskLike => ({
  _id: id,
  name: `Tarefa ${id}`,
  status: 'todo',
  priority: 1,
  pomodorosPlanned: 4,
  ...(day ? { deadline: dayToDeadline(day) } : {}),
  ...extra,
});
const ids = (list: Array<{ task: any }>) => list.map((i) => i.task._id);

describe('remainingPomodoros', () => {
  it('é o previsto menos o feito, com no mínimo 1', () => {
    expect(remainingPomodoros({ pomodorosPlanned: 4, pomodorosDid: 1 })).toBe(3);
    expect(remainingPomodoros({ pomodorosPlanned: 2, pomodorosDid: 5 })).toBe(1);
    expect(remainingPomodoros({})).toBe(1);
  });
});

describe('scoreTask', () => {
  it('atrasada pesa mais que vence hoje, que pesa mais que amanhã, e quanto mais atrasada mais pontos (com teto)', () => {
    const s = (day: string) => scoreTask(t('x', day), TODAY).score;
    expect(s('2026-12-02')).toBeGreaterThan(s('2026-12-03'));
    expect(s('2026-12-03')).toBeGreaterThan(s('2026-12-04'));
    expect(s('2026-12-04')).toBeGreaterThan(s('2026-12-06'));
    expect(s('2026-12-06')).toBeGreaterThan(s('2026-12-09'));
    expect(s('2026-12-09')).toBeGreaterThan(s('2026-12-20'));
    expect(s('2026-11-26')).toBeGreaterThan(s('2026-12-02')); // 7 dias > 1 dia de atraso
    expect(s('2026-10-01')).toBe(s('2026-11-01')); // o teto de atraso
  });

  it('as razões dizem o que pesou, em português', () => {
    expect(scoreTask(t('a', '2026-12-02'), TODAY).reasons).toContain('Atrasada há 1 dia');
    expect(scoreTask(t('a', '2026-11-30'), TODAY).reasons).toContain('Atrasada há 3 dias');
    expect(scoreTask(t('a', TODAY), TODAY).reasons).toContain('Vence hoje');
    expect(scoreTask(t('a', '2026-12-04'), TODAY).reasons).toContain('Vence amanhã');
    expect(scoreTask(t('a', '2026-12-06'), TODAY).reasons).toContain('Vence em 3 dias');
    expect(scoreTask(t('a', '2026-12-09'), TODAY).reasons).toContain('Vence em 6 dias');
    expect(scoreTask(t('a', '2026-12-20'), TODAY).reasons).toEqual([]);
  });

  it('prioridade soma por nível; só alta e urgente viram razão', () => {
    const p = (priority: number) => scoreTask(t('x', null, { priority }), TODAY);
    expect(p(4).score - p(1).score).toBe(3 * W.perPriorityLevel);
    expect(p(4).reasons).toContain('Prioridade urgente');
    expect(p(3).reasons).toContain('Prioridade alta');
    expect(p(2).reasons).not.toContain('Prioridade alta');
    expect(scoreTask(t('x', null, { priority: undefined }), TODAY).score).toBe(0);
  });

  it('em andamento e esforço pequeno somam pontos', () => {
    const base = scoreTask(t('x', null), TODAY).score;
    expect(scoreTask(t('x', null, { status: 'doing' }), TODAY).score - base).toBe(W.doing);
    expect(scoreTask(t('x', null, { status: 'review' }), TODAY).reasons).toContain(
      'Já está em andamento',
    );
    const quick = scoreTask(t('x', null, { pomodorosPlanned: 2 }), TODAY);
    expect(quick.score - base).toBe(W.quickWin);
    expect(quick.reasons).toContain('Rápida de fechar');
    expect(scoreTask(t('x', null, { pomodorosPlanned: 3 }), TODAY).score).toBe(base);
  });
});

describe('topForToday', () => {
  it('ordena por pontos e mostra só quem tem motivo de tempo ou de andamento', () => {
    const tasks = [
      t('longe', '2026-12-30'),
      t('atrasada', '2026-12-01'),
      t('hoje', TODAY),
      t('amanha', '2026-12-04'),
      t('sem-prazo', null, { priority: 4, pomodorosPlanned: 5 }),
      t('em-7-dias', '2026-12-10'),
      t('em-8-dias', '2026-12-11'),
    ];
    expect(ids(topForToday(tasks, TODAY))).toEqual(['atrasada', 'hoje', 'amanha', 'em-7-dias']);
  });

  it('uma tarefa em andamento entra mesmo sem prazo', () => {
    const tasks = [
      t('andando', null, { status: 'doing' }),
      t('revisao', null, { status: 'review' }),
      t('parada', null),
    ];
    expect(ids(topForToday(tasks, TODAY))).toEqual(['andando', 'revisao']);
  });

  it('esconde concluídas, modelos de recorrência e itens sem id', () => {
    const tasks = [
      t('feita', '2026-12-01', { isConcluded: true }),
      t('done', '2026-12-01', { status: 'done' }),
      t('modelo', '2026-12-01', { recurringRule: { frequency: 'daily' }, isRecurringInstance: false }),
      { name: 'sem id', deadline: dayToDeadline('2026-12-01') },
      t('ok', TODAY),
    ];
    expect(ids(topForToday(tasks, TODAY))).toEqual(['ok']);
  });

  it('respeita o limite e desempata pelo nome', () => {
    const tasks = ['d', 'a', 'c', 'b'].map((n) => t(n, TODAY));
    expect(ids(topForToday(tasks, TODAY, 3))).toEqual(['a', 'b', 'c']);
  });

  it('sem tarefas, lista vazia', () => {
    expect(topForToday([], TODAY)).toEqual([]);
    expect(topForToday(undefined as any, TODAY)).toEqual([]);
  });
});

describe('minimalToday', () => {
  const many = (n: number) =>
    Array.from({ length: n }, (_, i) => t(`t${i}`, TODAY, { priority: 4 - (i % 4) }));

  it('mostra até 7 e junta o resto em "mais N"', () => {
    for (const [n, shown, hidden] of [
      [6, 6, 0],
      [7, 7, 0],
      [8, 7, 1],
      [12, 7, 5],
    ] as const) {
      const r = minimalToday(many(n), TODAY);
      expect([r.shown.length, r.hidden.length]).toEqual([shown, hidden]);
    }
    expect(MINIMAL_TODAY_MAX).toBe(7);
  });

  it('só entra o que vence hoje ou já atrasou', () => {
    const r = minimalToday(
      [t('hoje', TODAY), t('velha', '2026-12-01'), t('amanha', '2026-12-04'), t('sem', null)],
      TODAY,
    );
    expect(ids(r.shown)).toEqual(['velha', 'hoje']);
  });

  it('os que ficam de fora são os de menos pontos', () => {
    const r = minimalToday(
      [t('a', TODAY, { priority: 1 }), t('b', TODAY, { priority: 4 }), t('c', TODAY, { priority: 2 })],
      TODAY,
      2,
    );
    expect(ids(r.shown)).toEqual(['b', 'c']);
    expect(ids(r.hidden)).toEqual(['a']);
  });
});

describe('loadByDay e suggestDay', () => {
  const cap = 240; // 8 pomodoros

  it('soma, por dia, o que falta das tarefas abertas', () => {
    const load = loadByDay([
      t('a', TODAY, { pomodorosPlanned: 4 }),
      t('b', TODAY, { pomodorosPlanned: 4, pomodorosDid: 3 }),
      t('c', '2026-12-04'),
      t('feita', TODAY, { isConcluded: true }),
      t('sem', null),
    ]);
    expect(load.get(TODAY)).toBe((4 + 1) * 30);
    expect(load.get('2026-12-04')).toBe(4 * 30);
    expect(load.size).toBe(2);
  });

  it('sugere o primeiro dia em que a tarefa cabe', () => {
    const tasks = [
      t('cheio', TODAY, { pomodorosPlanned: 8 }),
      t('mov', '2026-11-30', { pomodorosPlanned: 4 }),
    ];
    // hoje já está cheio (8 pomodoros): a tarefa de 4 vai para amanhã
    expect(suggestDay(tasks[1]!, tasks, TODAY, cap)).toBe('2026-12-04');
    expect(suggestDay(tasks[1]!, tasks, TODAY, 999)).toBe(TODAY);
  });

  it('cabe exatamente na capacidade: o dia ainda serve', () => {
    const tasks = [
      t('a', TODAY, { pomodorosPlanned: 4 }),
      t('mov', '2026-11-30', { pomodorosPlanned: 4 }),
    ];
    expect(suggestDay(tasks[1]!, tasks, TODAY, 240)).toBe(TODAY); // 4 + 4 pomodoros = 240 min
    expect(suggestDay(tasks[1]!, tasks, TODAY, 239)).toBe('2026-12-04');
  });

  it('a própria tarefa não conta na carga do dia em que está', () => {
    const tasks = [t('a', TODAY, { pomodorosPlanned: 8 })];
    expect(suggestDay(tasks[0]!, tasks, TODAY, cap)).toBe(TODAY);
  });

  it('se nenhum dia couber em 14 dias, devolve o primeiro', () => {
    const tasks = [t('grande', null, { pomodorosPlanned: 12 })];
    expect(suggestDay(tasks[0]!, tasks, TODAY, 60)).toBe(TODAY);
  });

  it('pula os dias lotados em sequência', () => {
    const tasks = [
      t('d0', TODAY, { pomodorosPlanned: 8 }),
      t('d1', '2026-12-04', { pomodorosPlanned: 8 }),
      t('d2', '2026-12-05', { pomodorosPlanned: 7 }),
      t('mov', '2026-11-30', { pomodorosPlanned: 2 }),
    ];
    expect(suggestDay(tasks[3]!, tasks, TODAY, cap)).toBe('2026-12-06');
  });
});

describe('atRisk', () => {
  it('atrasadas, e as que vencem hoje ou amanhã sem ter começado; as em andamento não', () => {
    const tasks = [
      t('velha', '2026-12-01'),
      t('hoje-parada', TODAY),
      t('hoje-andando', TODAY, { status: 'doing' }),
      t('amanha-parada', '2026-12-04'),
      t('depois', '2026-12-05'),
      t('sem', null),
      t('feita', '2026-12-01', { isConcluded: true }),
    ];
    const risk = atRisk(tasks, TODAY, 240);
    expect(risk.map((r) => [r.task._id, r.kind])).toEqual([
      ['velha', 'overdue'],
      ['hoje-parada', 'due-soon'],
      ['amanha-parada', 'due-soon'],
    ]);
    expect(risk.map((r) => r.reason)).toEqual([
      'Atrasada há 2 dias',
      'Vence hoje e ainda não começou',
      'Vence amanhã e ainda não começou',
    ]);
  });

  it('as mais atrasadas primeiro, e atrasada sempre antes de "vence logo"', () => {
    const risk = atRisk([t('hoje', TODAY), t('a1', '2026-12-02'), t('a5', '2026-11-28')], TODAY, 240);
    expect(risk.map((r) => r.task._id)).toEqual(['a5', 'a1', 'hoje']);
  });

  it('uma atrasada é replanejada a partir de hoje; "vence logo" a partir do dia seguinte ao prazo', () => {
    const tasks = [t('velha', '2026-12-01'), t('hoje', TODAY)];
    const byId = Object.fromEntries(atRisk(tasks, TODAY, 999).map((r) => [r.task._id, r.suggestedDay]));
    expect(byId).toEqual({ velha: TODAY, hoje: '2026-12-04' });
  });

  it('sem nada em risco, lista vazia', () => {
    expect(atRisk([t('ok', '2026-12-20')], TODAY, 240)).toEqual([]);
    expect(atRisk(undefined as any, TODAY, 240)).toEqual([]);
  });
});

describe('suggestBlocks', () => {
  const tasks = [
    t('a', '2026-12-01', { pomodorosPlanned: 4 }),
    t('b', TODAY, { pomodorosPlanned: 3 }),
    t('c', '2026-12-04', { pomodorosPlanned: 5 }),
    t('d', '2026-12-05', { pomodorosPlanned: 2 }),
  ];

  it('enche a capacidade do dia em pomodoros, na ordem de pontos, com no máximo 3 blocos', () => {
    const blocks = suggestBlocks(tasks, TODAY, 240);
    expect(blocks.map((b) => [b.task._id, b.pomodoros])).toEqual([
      ['a', 4],
      ['b', 3],
      ['c', 1], // sobraram 8 − 7 = 1 pomodoro
    ]);
  });

  it('com pouca capacidade, o último bloco é cortado; menos que um pomodoro, nenhum', () => {
    expect(suggestBlocks(tasks, TODAY, 90).map((b) => b.pomodoros)).toEqual([3]);
    expect(suggestBlocks(tasks, TODAY, 29)).toEqual([]);
    expect(suggestBlocks([], TODAY, 240)).toEqual([]);
  });

  it('respeita o máximo de blocos e leva as razões de cada tarefa', () => {
    expect(suggestBlocks(tasks, TODAY, 999, 2)).toHaveLength(2);
    expect(suggestBlocks(tasks, TODAY, 240)[0]!.reasons).toContain('Atrasada há 2 dias');
  });
});
