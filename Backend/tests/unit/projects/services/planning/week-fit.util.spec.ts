/** A semana ainda cabe? (Fase 15B, item 24, ADR-032). */
import {
  WEEK_FIT_SPAN,
  fitWeek,
  type WeekGoal,
  type WeekInput,
} from '@src/projects/services/planning/week-fit.util';
import { addDays, type PlanTask } from '@src/projects/services/planning/day-plan.util';

const TODAY = '2026-12-23';
const day = (n: number) => addDays(TODAY, n);

/** Uma tarefa de `pomodoros` meias horas para daqui a `inDays` dias. */
const task = (
  id: string,
  inDays: number,
  pomodoros: number,
  extra: Partial<PlanTask> = {},
): PlanTask => ({
  id,
  name: id,
  priority: 2,
  pomodorosPlanned: pomodoros,
  deadline: `${day(inDays)}T15:00:00.000Z`,
  ...extra,
});
const goal = (extra: Partial<WeekGoal> = {}): WeekGoal => ({
  projectId: 'tcc',
  role: 'main',
  name: 'TCC',
  goal: 300,
  minutes: 60,
  until: day(3),
  ...extra,
});
const fit = (tasks: PlanTask[], extra: Partial<WeekInput> = {}) =>
  fitWeek({
    tasks,
    today: TODAY,
    tzOffsetMinutes: 180,
    capacity: Array(WEEK_FIT_SPAN).fill(120),
    leftToday: 120,
    goals: [],
    ignored: new Set(),
    ...extra,
  });

describe('fitWeek', () => {
  it('não propõe nada quando cabe, mesmo com um dia cheio: dá para adiantar', () => {
    // 4 h na sexta, com 2 h por dia: cabe em dois dias
    expect(fit([task('a', 2, 8)])).toEqual({ tight: false, proposals: [], undated: 0, overdue: 0 });
  });

  it('leva a tarefa de menor prioridade para o primeiro dia com espaço, com os números do aperto', () => {
    const { tight, proposals } = fit([task('urgente', 0, 4, { priority: 4 }), task('livre', 0, 4)]);
    expect(tight).toBe(true);
    expect(proposals).toEqual([
      {
        key: 'move:livre',
        kind: 'move',
        taskId: 'livre',
        name: 'livre',
        from: TODAY,
        to: day(1),
        until: TODAY,
        work: 240,
        free: 120,
      },
    ]);
  });

  it('pula o dia já cheio e não passa do prazo do projeto', () => {
    const tasks = [
      task('a', 0, 4, { priority: 4 }),
      task('b', 0, 4, { projectId: 'p' }),
      task('cheia', 1, 4, { priority: 4 }),
    ];
    expect(fit(tasks).proposals.map((p) => [p.key, p.to])).toEqual([['move:b', day(2)]]);
    const { tight, proposals } = fit(tasks, { projectDeadlineDays: new Map([['p', 1]]) });
    expect(tight).toBe(true);
    expect(proposals.map(({ key }) => key)).not.toContain('move:b');
  });

  it('não move hábito, tarefa que libera outra, nem o que já foi ignorado', () => {
    const tasks = [
      task('habito', 0, 4, { priority: 1, parentRecurringId: 's' }),
      task('base', 0, 4, { priority: 1 }),
      task('ignorada', 0, 4, { priority: 1 }),
    ];
    const { tight, proposals } = fit(tasks, {
      unlocks: new Map([['base', 1]]),
      ignored: new Set(['move:ignorada']),
    });
    expect({ tight, proposals }).toEqual({ tight: true, proposals: [] });
  });

  it('baixa a meta do plano antes de mexer em prazo, primeiro a do apoio', () => {
    // livres até o dia 3: 8 h; tarefas: 6 h; falta do plano: 4 h
    const tasks = [task('a', 3, 12)];
    const [first, ...rest] = fit(tasks, { goals: [goal()] }).proposals;
    expect(first).toMatchObject({ key: 'goal:tcc', from: 300, to: 180, missing: 240, until: day(3) });
    expect(rest).toEqual([]);

    const support = goal({ projectId: 'ingles', role: 'support', goal: 90, minutes: 0 });
    const both = fit(tasks, { goals: [goal(), support] }).proposals;
    expect(both.map(({ key, to }) => [key, to])).toEqual([
      ['goal:ingles', 30],
      ['goal:tcc', 150],
    ]);
  });

  it('a tarefa do próprio plano não conta duas vezes com a meta', () => {
    // 4 h que faltam da meta são justamente as 4 h da tarefa
    expect(fit([task('cap', 3, 8, { projectId: 'tcc' })], { goals: [goal()] }).tight).toBe(false);
  });

  it('hoje conta o dia inteiro, mas o que já passou não ajuda os dias seguintes', () => {
    const tasks = [task('a', 0, 2), task('b', 1, 4)];
    expect(fit([tasks[0]], { leftToday: 0 }).tight).toBe(false);
    expect(fit(tasks).tight).toBe(false);
    const { proposals } = fit(tasks, { leftToday: 0 });
    expect(proposals[0]).toMatchObject({ until: day(1), work: 180, free: 120 });
  });

  it('conta à parte o que não tem prazo e o que atrasou, e para em três propostas', () => {
    const many = Array.from({ length: 8 }, (_, i) => task(`t${i}`, 0, 4));
    const result = fit([...many, task('velha', -2, 4), { ...task('solta', 0, 1), deadline: null }]);
    expect(result).toMatchObject({ undated: 1, overdue: 1 });
    expect(result.proposals).toHaveLength(3);
    expect(new Set(result.proposals.map(({ key }) => key)).size).toBe(3);
  });
});
