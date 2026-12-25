import { describe, expect, it, vi } from 'vitest';
import { ref } from 'vue';
import {
  countDoing,
  getCardJitterStyle,
  getEffectiveStatus,
  getMoveBlockReason,
  getTaskId,
  getWipWarning,
  isDoneVisible,
  isHabitTask,
  wipCounterLabel,
  archivedProjectIds,
  withoutArchivedOpenTasks,
} from '~/features/tasks/composables/kanbanRules';
import type { TaskLike } from '~/models/Task';
import { useKanbanDrag } from '~/features/tasks/composables/useKanbanDrag';

vi.mock('~/composables/audio/useGuildAudio', () => ({
  useGuildAudio: () => ({ playParchmentDragSound: vi.fn() }),
}));

describe('kanbanRules', () => {
  it('getTaskId aceita _id ou id e devolve texto; sem nenhum, nulo', () => {
    expect(getTaskId({ _id: 'a' } as any)).toBe('a');
    expect(getTaskId({ id: 7 } as any)).toBe('7');
    expect(getTaskId({} as any)).toBeNull();
    expect(getTaskId(null)).toBeNull();
    expect(getTaskId(undefined)).toBeNull();
  });

  it('getEffectiveStatus: concluída vence o status, revisão é "em andamento", o resto é "aberto"', () => {
    expect(getEffectiveStatus({ isConcluded: true, status: 'todo' })).toBe('done');
    expect(getEffectiveStatus({ status: 'done' })).toBe('done');
    expect(getEffectiveStatus({ status: 'doing' })).toBe('doing');
    expect(getEffectiveStatus({ status: 'review' })).toBe('doing');
    expect(getEffectiveStatus({ status: 'todo' })).toBe('todo');
    expect(getEffectiveStatus({ status: 'outro' as never })).toBe('todo');
    expect(getEffectiveStatus(null)).toBe('todo');
  });

  it('isDoneVisible usa a data mais específica e tolera a falta dela', () => {
    const now = Date.parse('2026-12-02T12:00:00Z');
    const ago = (h: number) => new Date(now - h * 3_600_000).toISOString();

    expect(isDoneVisible({ statusUpdatedAt: ago(23) }, now)).toBe(true);
    expect(isDoneVisible({ statusUpdatedAt: ago(24) }, now)).toBe(true); // exatamente 24 h ainda vale
    expect(isDoneVisible({ statusUpdatedAt: ago(25) }, now)).toBe(false);
    // statusUpdatedAt vem antes de updatedAt, que vem antes de createdAt
    expect(isDoneVisible({ statusUpdatedAt: ago(1), updatedAt: ago(99) }, now)).toBe(true);
    expect(isDoneVisible({ updatedAt: ago(99), createdAt: ago(1) }, now)).toBe(false);
    expect(isDoneVisible({ createdAt: ago(99) }, now)).toBe(false);
    expect(isDoneVisible({}, now)).toBe(true);
    expect(isDoneVisible({ statusUpdatedAt: 'ontem' }, now)).toBe(true);
  });

  it('getMoveBlockReason: concluída só fica em "done"; checklist incompleto trava a conclusão', () => {
    expect(getMoveBlockReason({ isConcluded: true }, 'doing')).toBe(
      'Tarefa concluída não pode ser movida para fora de "Concluído".',
    );
    expect(getMoveBlockReason({ isConcluded: true }, 'done')).toBeNull();

    expect(
      getMoveBlockReason(
        {
          checklist: [
            { item: 'x', completed: true },
            { item: 'x', completed: false },
          ],
        },
        'done',
      ),
    ).toBe('Checklist incompleto: 1/2 (50%). Complete todos os itens antes de concluir.');
    // item em texto (formato antigo) conta como não feito
    expect(getMoveBlockReason({ checklist: ['x'] }, 'done')).toContain('0/1 (0%)');
    expect(getMoveBlockReason({ checklist: [{ item: 'x', completed: true }] }, 'done')).toBeNull();
    // só vale ao concluir
    expect(getMoveBlockReason({ checklist: [{ item: 'x', completed: false }] }, 'doing')).toBeNull();
    expect(getMoveBlockReason({ checklist: [] }, 'done')).toBeNull();
    expect(getMoveBlockReason({}, 'done')).toBeNull();
  });

  it('getMoveBlockReason: hábitos concluem sem checklist, de qualquer um dos três jeitos de ser hábito', () => {
    const open = [{ item: 'x', completed: false }];
    expect(getMoveBlockReason({ microTaskType: 'habit', checklist: open }, 'done')).toBeNull();
    expect(getMoveBlockReason({ parentRecurringId: 'h1', checklist: open }, 'done')).toBeNull();
    expect(
      getMoveBlockReason(
        { recurringRule: { frequency: 'daily', interval: 1 }, checklist: open },
        'done',
      ),
    ).toBeNull();
  });

  it('getCardJitterStyle repete o padrão de 6 em 6, mas cada cartão fica um degrau acima', () => {
    const first = getCardJitterStyle(0);
    const seventh = getCardJitterStyle(6);
    expect(first).toMatchObject({ '--jx': '0px', '--jy': '0px', '--jr': '0deg', zIndex: '200' });
    expect(getCardJitterStyle(1)).toMatchObject({
      '--jx': '-8px',
      '--jy': '10px',
      '--jr': '-0.6deg',
      zIndex: '201',
    });
    expect(seventh['--jx']).toBe(first['--jx']);
    expect(seventh.zIndex).toBe('206');
  });
});

describe('useKanbanDrag: realce da coluna', () => {
  const setup = () =>
    useKanbanDrag({
      isLocked: ref(false),
      getTasks: () => [],
      showSnack: vi.fn(),
      onMoved: vi.fn(),
    });

  it('só realça durante um arrasto, e mexer dentro da própria coluna não tira o realce', () => {
    const drag = setup();
    const section = document.createElement('section');
    const child = document.createElement('div');
    section.appendChild(child);
    const outside = document.createElement('div');
    const over = { dataTransfer: { dropEffect: '' } } as any;

    // sem arrasto em curso, passar por cima não realça nada
    drag.onDragOverColumn(over, 'doing');
    expect(drag.dragOverStatus.value).toBeNull();

    // com um arrasto (começa por uma tarefa válida) a coluna passa a ser realçada
    drag.onDragStart(
      { preventDefault: vi.fn(), target: child, dataTransfer: null } as any,
      { _id: 'a' },
      'todo',
    );
    drag.onDragOverColumn(over, 'doing');
    expect(drag.dragOverStatus.value).toBe('doing');

    // sair para um filho da própria coluna mantém; sair para fora tira
    drag.onDragLeaveColumn({ currentTarget: section, relatedTarget: child } as any, 'doing');
    expect(drag.dragOverStatus.value).toBe('doing');
    drag.onDragLeaveColumn({ currentTarget: section, relatedTarget: outside } as any, 'doing');
    expect(drag.dragOverStatus.value).toBeNull();

    // sair de outra coluna não mexe no realce atual
    drag.onDragOverColumn(over, 'done');
    drag.onDragLeaveColumn({ currentTarget: section, relatedTarget: outside } as any, 'todo');
    expect(drag.dragOverStatus.value).toBe('done');
  });
});

describe('limite de andamento', () => {
  const doing = (id: string, extra: Record<string, unknown> = {}): TaskLike => ({
    _id: id,
    status: 'doing',
    ...extra,
  });
  const todo = (id: string, extra: Record<string, unknown> = {}): TaskLike => ({
    _id: id,
    status: 'todo',
    ...extra,
  });

  it('isHabitTask reconhece hábito pelo tipo, pela série ou pela regra de recorrência', () => {
    expect(isHabitTask({ microTaskType: 'habit' })).toBe(true);
    expect(isHabitTask({ parentRecurringId: 'x' })).toBe(true);
    expect(isHabitTask({ recurringRule: { frequency: 'daily', interval: 1 } })).toBe(true);
    expect(isHabitTask({ microTaskType: 'task' })).toBe(false);
    expect(isHabitTask(null)).toBe(false);
  });

  it('countDoing conta só as em andamento (revisão inclusive), sem hábitos nem concluídas, e ignora a tarefa dada', () => {
    const a = doing('a');
    const tasks: TaskLike[] = [
      a,
      doing('b'),
      { _id: 'r', status: 'review' },
      doing('h', { microTaskType: 'habit' }),
      doing('x', { isConcluded: true }),
      todo('t'),
    ];
    expect(countDoing(tasks)).toBe(3);
    expect(countDoing(tasks, a)).toBe(2);
  });

  it('getWipWarning avisa só ao chegar no limite, em Em Andamento, para tarefa que não está lá nem é hábito', () => {
    const tasks = [doing('a'), doing('b'), todo('c')];
    const warning = getWipWarning(tasks, tasks[2]!, 'doing', 2)!;
    expect(warning).toContain('Você já tem 2 missões em andamento (o limite é 2)');
    expect(getWipWarning(tasks, tasks[2]!, 'doing', 3)).toBeNull(); // ainda cabe
    expect(getWipWarning(tasks, tasks[2]!, 'doing', 0)).toBeNull(); // limite desligado
    expect(getWipWarning(tasks, tasks[2]!, 'done', 2)).toBeNull(); // outra coluna
    expect(getWipWarning(tasks, tasks[0]!, 'doing', 1)).toBeNull(); // já está em andamento
    expect(getWipWarning(tasks, todo('h', { microTaskType: 'habit' }), 'doing', 1)).toBeNull();
  });

  it('o texto usa singular com uma missão', () => {
    const tasks = [doing('a'), todo('c')];
    expect(getWipWarning(tasks, tasks[1]!, 'doing', 1)).toContain('1 missão em andamento');
  });

  it('wipCounterLabel mostra "n/limite" com limite e só "n" sem limite', () => {
    expect(wipCounterLabel(2, 3)).toBe('2/3');
    expect(wipCounterLabel(2, 0)).toBe('2');
    expect(wipCounterLabel(0, 3)).toBe('0/3');
  });
});

describe('projeto arquivado fora do quadro (P-05)', () => {
  const projects = [
    { _id: 'p1', status: 'archived' },
    { _id: 'p2', status: 'in-progress' },
    { _id: 'p3', status: 'completed' },
  ];

  it('só os projetos com situação "archived" contam', () => {
    expect([...archivedProjectIds(projects)]).toEqual(['p1']);
    expect(archivedProjectIds([]).size).toBe(0);
  });

  it('tira as abertas do projeto arquivado, com o projeto como id ou como objeto, e deixa as cumpridas', () => {
    const tasks = [
      { name: 'aberta, id', project: 'p1', isConcluded: false },
      { name: 'aberta, objeto', project: { _id: 'p1', name: 'Chinês' }, isConcluded: false },
      { name: 'cumprida', project: 'p1', isConcluded: true },
      { name: 'outro projeto', project: 'p2', isConcluded: false },
      { name: 'sem projeto', isConcluded: false },
    ];
    expect(withoutArchivedOpenTasks(tasks, archivedProjectIds(projects)).map((t) => t.name)).toEqual([
      'cumprida',
      'outro projeto',
      'sem projeto',
    ]);
  });

  it('tira as guardadas e arquivadas, mesmo sem projeto arquivado, e deixa o hábito pausado', () => {
    const tasks = [
      { name: 'normal', project: 'p2' },
      { name: 'guardada', shelf: 'parked' },
      { name: 'arquivada', shelf: 'archived' },
      { name: 'arquivada e cumprida', shelf: 'archived', isConcluded: true },
      { name: 'hábito pausado', shelf: 'paused' },
    ];
    expect(withoutArchivedOpenTasks(tasks, new Set()).map((t) => t.name)).toEqual([
      'normal',
      'arquivada e cumprida',
      'hábito pausado',
    ]);
  });
});
