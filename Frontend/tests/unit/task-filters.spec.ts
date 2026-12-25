import { beforeEach, describe, expect, it } from 'vitest';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import {
  countActiveFilters,
  difficultyBucket,
  matchesTaskFilters,
  priorityBucket,
  sortTasks,
  taskStatusOf,
} from '~/composables/utils/taskFilters';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';

const TODAY = '2026-12-03';
const due = (day: string) => ({ deadline: dayToDeadline(day) });
const task = (extra: Record<string, unknown> = {}) => ({ name: 't', ...extra });
const names = (list: any[]) => list.map((t) => t.name);

describe('buckets', () => {
  it('prioridade e dificuldade 1..4 viram baixa/média/alta e fácil/média/difícil', () => {
    expect([undefined, 1, 2, 3, 4].map(priorityBucket)).toEqual([
      'low',
      'low',
      'medium',
      'high',
      'high',
    ]);
    expect([undefined, null, 1, 2, 3, 4, 'x'].map(difficultyBucket)).toEqual([
      'easy',
      'easy',
      'easy',
      'medium',
      'hard',
      'hard',
      'easy',
    ]);
  });
});

describe('taskStatusOf', () => {
  it('concluída conta como done, sem status como todo, review e doing ficam', () => {
    expect(taskStatusOf({ isConcluded: true, status: 'doing' })).toBe('done');
    expect(taskStatusOf({})).toBe('todo');
    expect(taskStatusOf({ status: 'doing' })).toBe('doing');
    expect(taskStatusOf({ status: 'review' })).toBe('review');
    expect(taskStatusOf({ status: 'qualquer' as never })).toBe('todo');
  });
});

describe('matchesTaskFilters', () => {
  it('sem filtros, tudo passa', () => {
    expect(matchesTaskFilters(task(), {}, TODAY)).toBe(true);
  });

  it('mantém os três filtros antigos', () => {
    expect(matchesTaskFilters(task({ project: 'p1' }), { projectFilter: 'p1' }, TODAY)).toBe(true);
    expect(matchesTaskFilters(task({ project: 'p2' }), { projectFilter: 'p1' }, TODAY)).toBe(false);
    expect(matchesTaskFilters(task({ microTaskType: 'habit' }), { typeFilter: 'habit' }, TODAY)).toBe(
      true,
    );
    expect(matchesTaskFilters(task(), { typeFilter: 'task' }, TODAY)).toBe(true);
    expect(matchesTaskFilters(task({ priority: 4 }), { priorityFilter: 'high' }, TODAY)).toBe(true);
    expect(matchesTaskFilters(task({ priority: 1 }), { priorityFilter: 'high' }, TODAY)).toBe(false);
  });

  it('filtra por status e por dificuldade', () => {
    expect(matchesTaskFilters(task({ status: 'doing' }), { statusFilter: 'doing' }, TODAY)).toBe(true);
    expect(matchesTaskFilters(task({ status: 'doing' }), { statusFilter: 'todo' }, TODAY)).toBe(false);
    expect(matchesTaskFilters(task({ difficult: 4 }), { difficultyFilter: 'hard' }, TODAY)).toBe(true);
    expect(matchesTaskFilters(task({ difficult: 2 }), { difficultyFilter: 'hard' }, TODAY)).toBe(false);
  });

  it('prazo: atrasadas, hoje, próximos 7 dias e sem prazo', () => {
    const overdue = task({ ...due('2026-12-02') });
    const today = task({ ...due('2026-12-03') });
    const in6 = task({ ...due('2026-12-09') });
    const in7 = task({ ...due('2026-12-10') });
    const none = task();
    const f = (dueFilter: string) =>
      [overdue, today, in6, in7, none].map((t) => matchesTaskFilters(t, { dueFilter }, TODAY));
    expect(f('overdue')).toEqual([true, false, false, false, false]);
    expect(f('today')).toEqual([false, true, false, false, false]);
    expect(f('week')).toEqual([false, true, true, false, false]);
    expect(f('none')).toEqual([false, false, false, false, true]);
  });

  it('atrasada concluída não conta como atrasada', () => {
    expect(
      matchesTaskFilters(
        task({ ...due('2026-11-01'), isConcluded: true }),
        { dueFilter: 'overdue' },
        TODAY,
      ),
    ).toBe(false);
  });

  it('combina os filtros: todos precisam passar', () => {
    const t = task({ project: 'p1', status: 'doing', difficult: 3, ...due('2026-12-03') });
    expect(
      matchesTaskFilters(
        t,
        { projectFilter: 'p1', statusFilter: 'doing', difficultyFilter: 'hard', dueFilter: 'today' },
        TODAY,
      ),
    ).toBe(true);
    expect(
      matchesTaskFilters(
        t,
        { projectFilter: 'p1', statusFilter: 'doing', difficultyFilter: 'easy' },
        TODAY,
      ),
    ).toBe(false);
  });
});

describe('countActiveFilters', () => {
  it('conta só os que têm valor', () => {
    expect(countActiveFilters({})).toBe(0);
    expect(countActiveFilters({ projectFilter: 'p', statusFilter: 'todo', dueFilter: '' })).toBe(2);
    expect(
      countActiveFilters({
        projectFilter: 'p',
        typeFilter: 't',
        priorityFilter: 'high',
        statusFilter: 's',
        difficultyFilter: 'd',
        dueFilter: 'week',
      }),
    ).toBe(6);
  });
});

describe('sortTasks', () => {
  const list = [
    { name: 'sem prazo' },
    {
      name: 'dia 5',
      ...due('2026-12-05'),
      priority: 2,
      difficult: 4,
      createdAt: '2026-11-03T10:00:00Z',
    },
    {
      name: 'dia 1',
      ...due('2026-12-01'),
      priority: 4,
      difficult: 1,
      createdAt: '2026-11-01T10:00:00Z',
    },
    { name: 'dia 3', ...due('2026-12-03'), priority: 3, createdAt: '2026-11-02T10:00:00Z' },
  ];

  it('sem chave, devolve uma cópia na mesma ordem', () => {
    const out = sortTasks(list, { key: '', direction: 'asc' });
    expect(names(out)).toEqual(names(list));
    expect(out).not.toBe(list);
  });

  it('ordena por prazo, com quem não tem prazo sempre no fim', () => {
    expect(names(sortTasks(list, { key: 'deadline', direction: 'asc' }))).toEqual([
      'dia 1',
      'dia 3',
      'dia 5',
      'sem prazo',
    ]);
    expect(names(sortTasks(list, { key: 'deadline', direction: 'desc' }))).toEqual([
      'dia 5',
      'dia 3',
      'dia 1',
      'sem prazo',
    ]);
  });

  it('ordena por prioridade e por dificuldade (sem valor no fim)', () => {
    expect(names(sortTasks(list, { key: 'priority', direction: 'desc' }))).toEqual([
      'dia 1',
      'dia 3',
      'dia 5',
      'sem prazo',
    ]);
    expect(names(sortTasks(list, { key: 'difficulty', direction: 'desc' }))).toEqual([
      'dia 5',
      'dia 1',
      'sem prazo',
      'dia 3',
    ]);
  });

  it('ordena por criação', () => {
    expect(names(sortTasks(list, { key: 'created', direction: 'asc' }))).toEqual([
      'dia 1',
      'dia 3',
      'dia 5',
      'sem prazo',
    ]);
  });

  it('empate mantém a ordem de antes (estável) e não altera a lista original', () => {
    const tied = [
      task({ name: 'a', priority: 2 }),
      task({ name: 'b', priority: 2 }),
      task({ name: 'c', priority: 2 }),
    ];
    expect(names(sortTasks(tied, { key: 'priority', direction: 'asc' }))).toEqual(['a', 'b', 'c']);
    expect(names(sortTasks(tied, { key: 'priority', direction: 'desc' }))).toEqual(['a', 'b', 'c']);
    const before = names(list);
    sortTasks(list, { key: 'deadline', direction: 'desc' });
    expect(names(list)).toEqual(before);
  });

  it('data de criação inválida conta como sem valor', () => {
    const out = sortTasks(
      [task({ name: 'x', createdAt: 'lixo' }), task({ name: 'y', createdAt: '2026-01-01' })],
      {
        key: 'created',
        direction: 'asc',
      },
    );
    expect(names(out)).toEqual(['y', 'x']);
  });
});

describe('useTaskFilterState', () => {
  beforeEach(() => resetExtraTaskFilters());

  it('começa sem filtros e sem ordenação', () => {
    const { extraFilters, sort, activeExtraCount } = useTaskFilterState();
    expect(extraFilters.value).toEqual({
      statusFilter: '',
      difficultyFilter: '',
      dueFilter: '',
      searchQuery: '',
    });
    expect(sort.value).toEqual({ key: '', direction: 'asc' });
    expect(activeExtraCount.value).toBe(0);
  });

  it('o estado é compartilhado, conta os filtros novos e reset limpa tudo', () => {
    const a = useTaskFilterState();
    const b = useTaskFilterState();
    a.state.statusFilter = 'doing';
    a.state.dueFilter = 'week';
    a.state.searchQuery = 'louça';
    a.state.sortKey = 'deadline';
    a.state.sortDirection = 'desc';
    expect(b.extraFilters.value).toEqual({
      statusFilter: 'doing',
      difficultyFilter: '',
      dueFilter: 'week',
      searchQuery: 'louça',
    });
    expect(b.activeExtraCount.value).toBe(3); // a ordenação não conta
    expect(b.sort.value).toEqual({ key: 'deadline', direction: 'desc' });
    b.reset();
    expect(a.activeExtraCount.value).toBe(0);
    expect(a.state.searchQuery).toBe('');
    expect(a.sort.value).toEqual({ key: '', direction: 'asc' });
  });
});
