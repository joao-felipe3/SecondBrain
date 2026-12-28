import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mount, type VueWrapper, flushPromises } from '@vue/test-utils';
import { createPinia, setActivePinia } from 'pinia';
import { defineComponent, h, nextTick } from 'vue';
import { resetExtraTaskFilters, useTaskFilterState } from '~/composables/utils/useTaskFilterState';
import KanbanBoard from '~/features/tasks/components/kanban/KanbanBoard.vue';
import {
  PAPER_SIZE,
  SCENE_PAPER_LAYOUT,
  paperLayoutForWidth,
} from '~/features/tasks/composables/useTasksScene';
import { useTaskStore } from '~/stores/task';
import { useUiGuildStore } from '~/stores/uiGuild';

// ---------- dublês dos módulos de fora ----------
const audio = vi.hoisted(() => ({
  playParchmentDragSound: vi.fn(),
  playWaxStampSound: vi.fn(),
  playQuillScratchSound: vi.fn(),
  playPaperTearSound: vi.fn(),
}));
const zoom = vi.hoisted(() => ({ zoomIntoTask: vi.fn(), zoomOutTask: vi.fn() }));
const actions = vi.hoisted(() => ({ handleEdit: vi.fn(), handleDelete: vi.fn() }));

const wip = vi.hoisted(() => ({ limit: { value: 0 } as { value: number } }));
const confirm = vi.hoisted(() => ({ askConfirm: vi.fn() }));
vi.mock('~/composables/useSettings', () => ({
  useSettings: () => ({
    effective: {
      value: {
        get wipLimit() {
          return wip.limit.value;
        },
      },
    },
    ensureSettings: vi.fn(),
  }),
}));
vi.mock('~/composables/ui/useConfirm', () => confirm);
vi.mock('~/composables/audio/useGuildAudio', () => ({ useGuildAudio: () => audio }));
vi.mock('~/features/tasks/composables/useZoomController', () => ({ useZoomController: () => zoom }));
vi.mock('~/features/tasks/composables/useTaskActions', () => ({ useTaskActions: () => actions }));

// ---------- observadores que o jsdom não tem ----------
type ObserverRecord = { callback: IntersectionObserverCallback; root: Element | null | undefined };
let intersections: ObserverRecord[] = [];

class FakeIntersectionObserver {
  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    intersections.push({ callback, root: options?.root as Element | null | undefined });
  }
  observe() {}
  disconnect() {}
  unobserve() {}
}
class FakeResizeObserver {
  observe() {}
  disconnect() {}
  unobserve() {}
}

// ---------- componentes filhos de mentira (trocados por módulo: o Vite resolve o import do .vue) ----------
vi.mock('~/features/tasks/components/board/Paper.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'Paper',
      props: ['task', 'zoomed', 'create'],
      emits: [
        'close',
        'close-zoom',
        'edit-task',
        'delete-task',
        'navigate-task',
        'navigate-context',
        'habit-complete',
        'habit-skip',
      ],
      setup: (props) => () => h('div', { class: 'paper-stub', 'data-id': props.task?._id ?? '' }),
    }),
  };
});
vi.mock('~/features/tasks/components/modals/CompletionFeedbackModal.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'CompletionFeedbackModal',
      props: ['isOpen', 'task'],
      emits: ['close', 'confirmed'],
      setup: (props) => () =>
        props.isOpen ? h('div', { class: 'modal-stub' }, String(props.task?._id)) : null,
    }),
  };
});
vi.mock('~/features/tasks/components/kanban/KanbanCardAccents.vue', async () => {
  const { defineComponent, h } = await import('vue');
  return {
    default: defineComponent({
      name: 'KanbanCardAccents',
      props: ['task', 'column'],
      setup: (props) => () => h('i', { class: 'accents-stub', 'data-column': props.column }),
    }),
  };
});
const SnackbarStub = defineComponent({
  props: ['modelValue'],
  setup:
    (props, { slots }) =>
    () =>
      props.modelValue ? h('div', { class: 'snack' }, slots.default?.()) : null,
});

// ---------- tarefas ----------
const HOUR = 60 * 60 * 1000;
const NOW = new Date('2026-12-02T12:00:00Z').getTime();
const task = (id: string, extra: Record<string, unknown> = {}) => ({
  _id: id,
  name: `Missão ${id}`,
  status: 'todo',
  project: 'p1',
  priority: 2,
  ...extra,
});

let wrapper: VueWrapper | null = null;

/** Folha de zoom (componente), tipada como VueWrapper para ler props e vm. */
function zoomedPaper(w: ReturnType<typeof mountBoard>) {
  return w.findComponent('.zoomed-task-paper') as unknown as VueWrapper<any>;
}

function mountBoard(props: Record<string, unknown> = {}) {
  wrapper = mount(KanbanBoard, {
    attachTo: document.body,
    props: { tasks: [], projects: [{ _id: 'p1', name: 'Chinês', color: '#1f3a5f' }], ...props },
    global: {
      stubs: { teleport: true },
      components: {
        'v-snackbar': SnackbarStub,
        ClientOnly: defineComponent({
          setup:
            (_p, { slots }) =>
            () =>
              h('div', slots.default?.()),
        }),
      },
    },
  });
  return wrapper;
}

const column = (w: VueWrapper, status: string) => w.find(`.kanban-column[data-status="${status}"]`);
const cardIds = (w: VueWrapper, status: string) =>
  column(w, status)
    .findAll('.kanban-card-wrapper')
    .map((c) => c.attributes('data-task-id'));
const snack = (w: VueWrapper) => w.find('.snack').text();
const drop = (w: VueWrapper, status: string, id: string | null) =>
  column(w, status)
    .find('.kanban-column-body')
    .trigger('drop', { dataTransfer: { getData: () => id ?? '' } });
/** dispara um evento de arrasto cancelável e devolve se alguém chamou preventDefault */
function fireDrag(el: Element, type: string, dataTransfer: unknown = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: dataTransfer });
  el.dispatchEvent(event);
  return event.defaultPrevented;
}
const handleOf = (w: VueWrapper, id: string) => w.find(`[data-task-id="${id}"] .kanban-drag-handle`);

beforeEach(() => {
  wip.limit.value = 0;
  confirm.askConfirm.mockReset().mockResolvedValue(true);
  setActivePinia(createPinia());
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  intersections = [];
  vi.stubGlobal('IntersectionObserver', FakeIntersectionObserver);
  vi.stubGlobal('ResizeObserver', FakeResizeObserver);
  Object.values(audio).forEach((fn) => fn.mockReset());
  zoom.zoomIntoTask.mockReset();
  zoom.zoomOutTask.mockReset();
  actions.handleEdit.mockReset().mockResolvedValue('editado');
  actions.handleDelete.mockReset().mockResolvedValue('excluído');
});

afterEach(() => {
  wrapper?.unmount();
  wrapper = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

describe('KanbanBoard: colunas e filtros', () => {
  it('distribui as missões pelas três colunas, com o rótulo e a contagem de cada uma', () => {
    const w = mountBoard({
      tasks: [
        task('a'),
        task('b', { status: 'doing' }),
        task('c', { status: 'review' }), // revisão conta como "em andamento"
        task('d', { status: 'done', statusUpdatedAt: new Date(NOW - HOUR).toISOString() }),
        task('e', { isConcluded: true, statusUpdatedAt: new Date(NOW - HOUR).toISOString() }),
        task('f', { status: 'qualquer-coisa' }), // status desconhecido cai em "contratos abertos"
      ],
    });

    expect(w.findAll('.kanban-title').map((t) => t.text())).toEqual([
      'Contratos Abertos',
      'Em Andamento',
      'Missões Cumpridas',
    ]);
    expect(cardIds(w, 'todo')).toEqual(['a', 'f']);
    expect(cardIds(w, 'doing')).toEqual(['b', 'c']);
    expect(cardIds(w, 'done')).toEqual(['d', 'e']);
    expect(w.findAll('.kanban-count').map((c) => c.text())).toEqual(['2', '2', '2']);
  });

  it('esconde as cumpridas há mais de 24 horas, mas mantém as sem data', () => {
    const w = mountBoard({
      tasks: [
        task('novo', { status: 'done', statusUpdatedAt: new Date(NOW - 23 * HOUR).toISOString() }),
        task('velho', { status: 'done', statusUpdatedAt: new Date(NOW - 25 * HOUR).toISOString() }),
        task('semdata', { status: 'done' }),
        task('datainvalida', { status: 'done', statusUpdatedAt: 'ontem' }),
      ],
    });
    expect(cardIds(w, 'done')).toEqual(['novo', 'semdata', 'datainvalida']);
  });

  it('mostra a frase de coluna vazia e filtra por projeto, tipo e prioridade', async () => {
    const tasks = [
      task('a', { project: 'p1', priority: 1 }),
      task('b', { project: 'p2', priority: 4, microTaskType: 'habit' }),
    ];
    const w = mountBoard({ tasks, projectFilter: 'p2' });
    expect(cardIds(w, 'todo')).toEqual(['b']);
    expect(column(w, 'doing').find('.kanban-empty').text()).toBe('Nenhuma missão em andamento.');
    expect(column(w, 'done').find('.kanban-empty').text()).toBe('Nenhuma vitória nas últimas 24 h.');

    await w.setProps({ projectFilter: '', typeFilter: 'habit' });
    expect(cardIds(w, 'todo')).toEqual(['b']);

    await w.setProps({ typeFilter: '', priorityFilter: 'low' });
    expect(cardIds(w, 'todo')).toEqual(['a']);
  });

  it('cada cartão leva o tremor fixo da pilha e a coluna em que está', () => {
    const w = mountBoard({ tasks: [task('a'), task('b'), task('c')] });
    const wrappers = column(w, 'todo').findAll('.kanban-card-wrapper');
    expect(wrappers[0]!.attributes('style')).toContain('--jx: 0px');
    expect(wrappers[1]!.attributes('style')).toContain('--jx: -8px');
    expect(wrappers[1]!.attributes('style')).toContain('--jy: 10px');
    expect(wrappers[1]!.attributes('style')).toContain('z-index: 201');
    expect(column(w, 'todo').find('.accents-stub').attributes('data-column')).toBe('todo');
  });
});

describe('KanbanBoard: filtros novos e ordenação', () => {
  beforeEach(() => resetExtraTaskFilters());
  afterEach(() => resetExtraTaskFilters());

  it('filtra por status: só as missões daquele status aparecem', () => {
    const { state } = useTaskFilterState();
    state.statusFilter = 'doing';
    const w = mountBoard({
      tasks: [task('a'), task('b', { status: 'doing' }), task('c', { status: 'doing' })],
    });
    expect(cardIds(w, 'todo')).toEqual([]);
    expect(cardIds(w, 'doing')).toEqual(['b', 'c']);
  });

  const DATED = () => [
    task('velha', { deadline: '2026-12-01T12:00:00.000Z', difficult: 4 }),
    task('hoje', { deadline: '2026-12-02T12:00:00.000Z', difficult: 4 }),
    task('semprazo', { difficult: 1 }),
  ];

  it('filtra por prazo: só as atrasadas ("hoje" é 2/12/2026, pelo relógio simulado)', () => {
    useTaskFilterState().state.dueFilter = 'overdue';
    expect(cardIds(mountBoard({ tasks: DATED() }), 'todo')).toEqual(['velha']);
  });

  it('filtra por dificuldade', () => {
    useTaskFilterState().state.difficultyFilter = 'hard';
    expect(cardIds(mountBoard({ tasks: DATED() }), 'todo')).toEqual(['velha', 'hoje']);
  });

  it('o quadro acompanha as mudanças do painel ao vivo, sem recarregar', async () => {
    const { state } = useTaskFilterState();
    const w = mountBoard({ tasks: DATED() });
    expect(cardIds(w, 'todo')).toEqual(['velha', 'hoje', 'semprazo']);
    state.difficultyFilter = 'hard';
    await w.vm.$nextTick();
    expect(cardIds(w, 'todo')).toEqual(['velha', 'hoje']);
    state.dueFilter = 'overdue';
    await w.vm.$nextTick();
    expect(cardIds(w, 'todo')).toEqual(['velha']);
    state.difficultyFilter = '';
    state.dueFilter = '';
    await w.vm.$nextTick();
    expect(cardIds(w, 'todo')).toEqual(['velha', 'hoje', 'semprazo']);
  });

  it('ordena todas as colunas pela chave escolhida; sem chave, vale a ordem de antes', async () => {
    const tasks = [
      task('baixa', { priority: 1 }),
      task('alta', { priority: 4 }),
      task('media', { priority: 2 }),
      task('andando-alta', { status: 'doing', priority: 4 }),
      task('andando-baixa', { status: 'doing', priority: 1 }),
    ];
    const w = mountBoard({ tasks });
    expect(cardIds(w, 'todo')).toEqual(['baixa', 'alta', 'media']);

    const { state } = useTaskFilterState();
    state.sortKey = 'priority';
    state.sortDirection = 'desc';
    await w.vm.$nextTick();
    expect(cardIds(w, 'todo')).toEqual(['alta', 'media', 'baixa']);
    expect(cardIds(w, 'doing')).toEqual(['andando-alta', 'andando-baixa']);

    state.sortKey = '';
    await w.vm.$nextTick();
    expect(cardIds(w, 'todo')).toEqual(['baixa', 'alta', 'media']);
  });

  it('os filtros novos somam com os antigos', () => {
    const { state } = useTaskFilterState();
    state.statusFilter = 'todo';
    const w = mountBoard({
      projectFilter: 'p2',
      tasks: [
        task('a', { project: 'p1' }),
        task('b', { project: 'p2' }),
        task('c', { project: 'p2', status: 'doing' }),
      ],
    });
    expect(cardIds(w, 'todo')).toEqual(['b']);
    expect(cardIds(w, 'doing')).toEqual([]);
  });
});

describe('KanbanBoard: limite de andamento', () => {
  const doing = (id: string, extra: Record<string, unknown> = {}) =>
    task(id, { status: 'doing', ...extra });
  const setStatus = () =>
    vi.spyOn(useTaskStore(), 'setTaskStatus').mockResolvedValue({ success: true } as any);
  const counts = (w: VueWrapper) => w.findAll('.kanban-count').map((c) => c.text());

  it('sem limite, o contador da coluna é só o número', () => {
    const w = mountBoard({ tasks: [doing('a'), doing('b')] });
    expect(counts(w)).toEqual(['0', '2', '0']);
    expect(w.find('.kanban-count.is-over').exists()).toBe(false);
  });

  it('com limite, a coluna Em Andamento mostra "2/3", e passa a marcar quando excede', () => {
    wip.limit.value = 3;
    const w = mountBoard({ tasks: [doing('a'), doing('b')] });
    expect(counts(w)).toEqual(['0', '2/3', '0']);
    expect(w.findAll('.kanban-count')[1]!.attributes('title')).toBe('Limite de andamento: 3');
    expect(w.find('.kanban-count.is-over').exists()).toBe(false);

    const over = mountBoard({ tasks: [doing('a'), doing('b'), doing('c'), doing('d')] });
    expect(over.find('.kanban-count.is-over').text()).toBe('4/3');
  });

  it('mover para Em Andamento acima do limite pergunta antes; "mover mesmo assim" move', async () => {
    wip.limit.value = 2;
    const spy = setStatus();
    const w = mountBoard({ tasks: [doing('a'), doing('b'), task('c')] });
    await drop(w, 'doing', 'c');
    await flushPromises();
    expect(confirm.askConfirm).toHaveBeenCalledTimes(1);
    expect(confirm.askConfirm.mock.calls[0]![0]).toMatchObject({
      title: 'Limite de andamento',
      confirmText: 'Mover mesmo assim',
      cancelText: 'Deixar onde está',
    });
    expect(confirm.askConfirm.mock.calls[0]![0].message).toContain(
      '2 missões em andamento (o limite é 2)',
    );
    expect(spy).toHaveBeenCalledWith('c', 'doing');
  });

  it('se a pessoa recusar, a tarefa fica onde estava', async () => {
    wip.limit.value = 2;
    confirm.askConfirm.mockResolvedValue(false);
    const spy = setStatus();
    const w = mountBoard({ tasks: [doing('a'), doing('b'), task('c')] });
    await drop(w, 'doing', 'c');
    await flushPromises();
    expect(spy).not.toHaveBeenCalled();
  });

  it('abaixo do limite, sem limite, tarefa que já está em andamento e hábito não perguntam', async () => {
    const spy = setStatus();
    // abaixo do limite
    wip.limit.value = 3;
    let w = mountBoard({ tasks: [doing('a'), task('c')] });
    await drop(w, 'doing', 'c');
    await flushPromises();
    // sem limite
    wip.limit.value = 0;
    w.unmount();
    w = mountBoard({ tasks: [doing('a'), doing('b'), task('c')] });
    await drop(w, 'doing', 'c');
    await flushPromises();
    // hábito, mesmo no limite
    wip.limit.value = 1;
    w.unmount();
    w = mountBoard({ tasks: [doing('a'), task('h', { microTaskType: 'habit' })] });
    await drop(w, 'doing', 'h');
    await flushPromises();
    expect(confirm.askConfirm).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalledTimes(3);
  });

  it('soltar de volta na própria coluna Em Andamento não pergunta; mover para outra coluna também não', async () => {
    wip.limit.value = 1;
    const spy = setStatus();
    const w = mountBoard({ tasks: [doing('a'), doing('b'), task('c')] });
    await drop(w, 'doing', 'a');
    await flushPromises();
    await drop(w, 'done', 'c');
    await flushPromises();
    expect(confirm.askConfirm).not.toHaveBeenCalled();
    expect(spy).toHaveBeenCalledTimes(2);
  });
});

describe('KanbanBoard: celular', () => {
  const phone = (tasks: unknown[]) => mountBoard({ layout: 'phone', tasks });
  const rowIds = (w: VueWrapper) => w.findAll('.task-row').map((r) => r.attributes('data-task-id'));

  it('mostra as missões da aba escolhida, uma por linha, com a contagem de cada aba', async () => {
    useUiGuildStore().setMobileTaskTab('doing');
    const w = phone([task('a'), task('b', { status: 'doing' }), task('c', { status: 'doing' })]);

    expect(w.find('.kanban-columns').exists()).toBe(false);
    expect(rowIds(w)).toEqual(['b', 'c']);
    expect(w.findAll('[role="tab"]').map((t) => t.text().replace(/\s+/g, ' '))).toEqual([
      'Contratos 1',
      'Em combate 2',
      'Vitórias 0',
    ]);

    await w.findAll('[role="tab"]')[0]!.trigger('click');
    expect(useUiGuildStore().mobileTaskTab).toBe('todo');
    expect(rowIds(w)).toEqual(['a']);
  });

  it('tocar na missão abre o contrato, e a situação muda por toque com as regras do quadro', async () => {
    const setStatus = vi
      .spyOn(useTaskStore(), 'setTaskStatus')
      .mockResolvedValue({ success: true } as any);
    wip.limit.value = 1;
    const w = phone([task('a'), task('b', { status: 'doing' })]);
    await w.find('.row-open').trigger('click');
    await flushPromises();
    expect(w.find('.phone-sheet').attributes('aria-label')).toBe('Contrato');
    expect(w.emitted('zoom-in')).toHaveLength(1);
    const chips = () => w.findAll('.status-chip');
    expect(chips().map((b) => b.attributes('aria-pressed'))).toEqual(['true', 'false', 'false']);

    // passa do limite de andamento: pergunta antes
    confirm.askConfirm.mockResolvedValueOnce(false);
    await chips()[1]!.trigger('click');
    await flushPromises();
    expect(setStatus).not.toHaveBeenCalled();
    expect(chips()[1]!.attributes('aria-pressed')).toBe('false');

    await chips()[1]!.trigger('click');
    await flushPromises();
    expect(setStatus).toHaveBeenCalledWith('a', 'doing');
    expect(chips()[1]!.attributes('aria-pressed')).toBe('true');
  });

  it('permite mover e concluir direto na linha respeitando limite WIP e feedback de conclusão', async () => {
    const setStatus = vi
      .spyOn(useTaskStore(), 'setTaskStatus')
      .mockResolvedValue({ success: true } as any);
    wip.limit.value = 1;
    useUiGuildStore().setMobileTaskTab('todo');
    const w = phone([task('a'), task('b', { status: 'doing' })]);

    await w.find('.task-row[data-task-id="a"] .row-more-btn').trigger('click');
    confirm.askConfirm.mockResolvedValueOnce(false);
    await w.find('.task-row[data-task-id="a"] [data-move-to="doing"]').trigger('click');
    await flushPromises();
    expect(setStatus).not.toHaveBeenCalled();

    await w.find('.task-row[data-task-id="a"] .row-more-btn').trigger('click');
    await w.find('.task-row[data-task-id="a"] [data-move-to="doing"]').trigger('click');
    await flushPromises();
    expect(setStatus).toHaveBeenCalledWith('a', 'doing');

    await w.find('.task-row[data-task-id="a"] .row-more-btn').trigger('click');
    await w.find('.task-row[data-task-id="a"] [data-move-to="done"]').trigger('click');
    await flushPromises();
    expect(setStatus).toHaveBeenCalledWith('a', 'done');
  });
});

describe('KanbanBoard: renderização preguiçosa e tamanho das folhas', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => task(`t${i}`));

  it('mostra 7 cartões por coluna (limite cognitivo padrão) e libera mais 7 quando o fim da coluna aparece', async () => {
    const w = mountBoard({ tasks: many(20) });
    await nextTick();
    expect(cardIds(w, 'todo')).toHaveLength(7);
    expect(w.findAll('.kanban-count')[0]!.text()).toBe('20'); // a contagem é do total, não do que está na tela

    const todoBody = column(w, 'todo').find('.kanban-column-body').element;
    const observer = intersections.find((o) => o.root === todoBody)!;
    observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], observer as any);
    await nextTick();
    expect(cardIds(w, 'todo')).toHaveLength(14);

    observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], observer as any);
    observer.callback([{ isIntersecting: true } as IntersectionObserverEntry], observer as any);
    await nextTick();
    expect(cardIds(w, 'todo')).toHaveLength(20); // nunca passa do total
  });

  it('uma interseção "fora da tela" não carrega mais cartões', async () => {
    const w = mountBoard({ tasks: many(20) });
    await nextTick();
    const todoBody = column(w, 'todo').find('.kanban-column-body').element;
    const observer = intersections.find((o) => o.root === todoBody)!;
    observer.callback([{ isIntersecting: false } as IntersectionObserverEntry], observer as any);
    await nextTick();
    expect(cardIds(w, 'todo')).toHaveLength(7);
  });

  it('na cena, as folhas usam a escala medida e se sobrepõem na mesma linha', async () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(520);
    const w = mountBoard({ tasks: [task('a')] });
    await nextTick();
    await nextTick();

    const expected = paperLayoutForWidth(520, SCENE_PAPER_LAYOUT);
    const cardW = Math.round(PAPER_SIZE.width * expected.scale);
    const style = column(w, 'todo').find('.kanban-column-body').attributes('style')!;
    expect(style).toContain(`--paper-scale: ${expected.scale}`);
    expect(style).toContain(`--card-w: ${cardW}px`);
    expect(style).toContain(`--card-h: ${Math.round(PAPER_SIZE.height * expected.scale)}px`);
    const overlap = expected.perRow > 1 ? SCENE_PAPER_LAYOUT.overlap! : 0;
    expect(style).toContain(`repeat(${expected.perRow}, ${Math.round(cardW * (1 - overlap))}px)`);
    if (overlap > 0) expect(style).toContain('column-gap: 0px');
    width.mockRestore();
  });
});

describe('KanbanBoard: arrastar e soltar', () => {
  const dataTransfer = () => ({
    effectAllowed: '',
    dropEffect: '',
    setData: vi.fn(),
    getData: vi.fn(),
    setDragImage: vi.fn(),
  });

  it('começar a arrastar toca o som, guarda o id e marca o cartão; terminar limpa tudo', async () => {
    const w = mountBoard({ tasks: [task('a')] });
    const dt = dataTransfer();

    await handleOf(w, 'a').trigger('dragstart', { dataTransfer: dt });
    expect(audio.playParchmentDragSound).toHaveBeenCalledTimes(1);
    expect(dt.setData).toHaveBeenCalledWith('text/plain', 'a');
    expect(dt.effectAllowed).toBe('move');
    expect(dt.setDragImage).toHaveBeenCalledTimes(1);
    expect(w.find('[data-task-id="a"]').classes()).toContain('dragging');
    expect(document.querySelectorAll('.kanban-drag-preview')).toHaveLength(1);

    await handleOf(w, 'a').trigger('dragend');
    expect(w.find('[data-task-id="a"]').classes()).not.toContain('dragging');
    expect(document.querySelectorAll('.kanban-drag-preview')).toHaveLength(0);
  });

  it('não deixa arrastar missão concluída nem sem identificador, e avisa o motivo', async () => {
    const w = mountBoard({
      tasks: [
        task('feita', { isConcluded: true, statusUpdatedAt: new Date(NOW).toISOString() }),
        { name: 'sem id', status: 'todo' },
      ],
    });
    const cards = w.findAll('.kanban-drag-handle');

    expect(fireDrag(cards[1]!.element, 'dragstart', dataTransfer())).toBe(true);
    await nextTick();
    expect(snack(w)).toBe('Tarefa já concluída não pode ser movida.');

    expect(fireDrag(cards[0]!.element, 'dragstart', dataTransfer())).toBe(true);
    await nextTick();
    expect(snack(w)).toBe('Não foi possível mover a tarefa: identificador ausente.');
    expect(audio.playParchmentDragSound).not.toHaveBeenCalled();
  });

  it('realça a coluna sob o cursor durante o arrasto e solta o realce ao sair', async () => {
    const w = mountBoard({ tasks: [task('a')] });
    await handleOf(w, 'a').trigger('dragstart', { dataTransfer: dataTransfer() });

    await column(w, 'doing').trigger('dragover', { dataTransfer: { dropEffect: '' } });
    expect(column(w, 'doing').classes()).toContain('is-drop-target');

    await column(w, 'doing').trigger('dragleave', { relatedTarget: document.body });
    expect(column(w, 'doing').classes()).not.toContain('is-drop-target');
  });

  it('soltar numa coluna move a missão pela loja e avisa o pai', async () => {
    const setStatus = vi
      .spyOn(useTaskStore(), 'setTaskStatus')
      .mockResolvedValue({ success: true } as any);
    const w = mountBoard({ tasks: [task('a')] });

    await handleOf(w, 'a').trigger('dragstart', { dataTransfer: dataTransfer() });
    await drop(w, 'doing', null); // sem dado na transferência, vale o id guardado no começo do arrasto

    await vi.waitFor(() => expect(setStatus).toHaveBeenCalledWith('a', 'doing'));
    await vi.waitFor(() => expect(w.emitted('task-moved')).toHaveLength(1));
    expect(w.emitted('task-moved')![0]).toEqual([
      { taskId: 'a', fromStatus: 'todo', toStatus: 'doing' },
    ]);
    expect(w.findComponent({ name: 'CompletionFeedbackModal' }).props('isOpen')).toBe(false);
    expect(audio.playWaxStampSound).not.toHaveBeenCalled();
  });

  it('concluir pelo arrasto carimba o selo e abre o feedback da missão', async () => {
    vi.spyOn(useTaskStore(), 'setTaskStatus').mockResolvedValue({ success: true } as any);
    const w = mountBoard({ tasks: [task('a', { status: 'doing' })] });

    await drop(w, 'done', 'a');
    await vi.waitFor(() =>
      expect(w.findComponent({ name: 'CompletionFeedbackModal' }).props('isOpen')).toBe(true),
    );
    expect(audio.playWaxStampSound).toHaveBeenCalledTimes(1);
    expect(w.find('.modal-stub').text()).toBe('a');
    expect(w.emitted('task-moved')![0]).toEqual([
      { taskId: 'a', fromStatus: 'doing', toStatus: 'done' },
    ]);
  });

  it('se a loja recusa, mostra o motivo e não avisa o pai', async () => {
    vi.spyOn(useTaskStore(), 'setTaskStatus').mockResolvedValue({
      success: false,
      error: 'Servidor fora do ar',
    } as any);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const w = mountBoard({ tasks: [task('a')] });

    await drop(w, 'doing', 'a');
    await vi.waitFor(() => expect(snack(w)).toBe('Servidor fora do ar'));
    expect(w.emitted('task-moved')).toBeUndefined();
  });

  it('missão concluída não sai de "Cumpridas"', async () => {
    const setStatus = vi.spyOn(useTaskStore(), 'setTaskStatus');
    const w = mountBoard({
      tasks: [task('a', { isConcluded: true, statusUpdatedAt: new Date(NOW).toISOString() })],
    });

    await drop(w, 'todo', 'a');
    await vi.waitFor(() =>
      expect(snack(w)).toBe('Tarefa concluída não pode ser movida para fora de "Concluído".'),
    );
    expect(setStatus).not.toHaveBeenCalled();
  });

  it('com checklist incompleto não deixa concluir e diz quantos itens faltam', async () => {
    const setStatus = vi.spyOn(useTaskStore(), 'setTaskStatus');
    const w = mountBoard({
      tasks: [
        task('a', {
          status: 'doing',
          checklist: [{ text: 'x', completed: true }, { text: 'y', completed: false }, 'item antigo'],
        }),
      ],
    });

    await drop(w, 'done', 'a');
    await vi.waitFor(() =>
      expect(snack(w)).toBe(
        'Checklist incompleto: 1/3 (33%). Complete todos os itens antes de concluir.',
      ),
    );
    expect(setStatus).not.toHaveBeenCalled();

    // falta um só item: ainda não pode concluir
    await w.setProps({
      tasks: [
        task('b', {
          status: 'doing',
          checklist: [{ completed: true }, { completed: true }, { completed: false }],
        }),
      ],
    });
    await drop(w, 'done', 'b');
    await vi.waitFor(() =>
      expect(snack(w)).toBe(
        'Checklist incompleto: 2/3 (67%). Complete todos os itens antes de concluir.',
      ),
    );
    expect(setStatus).not.toHaveBeenCalled();
  });

  it('checklist completo e hábitos com checklist incompleto podem ser concluídos', async () => {
    const setStatus = vi
      .spyOn(useTaskStore(), 'setTaskStatus')
      .mockResolvedValue({ success: true } as any);
    const w = mountBoard({
      tasks: [
        task('ok', { status: 'doing', checklist: [{ completed: true }, { completed: true }] }),
        task('habito', { status: 'doing', microTaskType: 'habit', checklist: [{ completed: false }] }),
        task('recorrente', {
          status: 'doing',
          recurringRule: { frequency: 'daily' },
          checklist: [{ completed: false }],
        }),
      ],
    });

    for (const id of ['ok', 'habito', 'recorrente']) await drop(w, 'done', id);
    await vi.waitFor(() => expect(setStatus).toHaveBeenCalledTimes(3));
  });

  it('soltar algo que não é uma missão conhecida não faz nada', async () => {
    const setStatus = vi.spyOn(useTaskStore(), 'setTaskStatus');
    const w = mountBoard({ tasks: [task('a')] });

    await drop(w, 'doing', null);
    await drop(w, 'doing', 'fantasma');
    expect(setStatus).not.toHaveBeenCalled();
  });
});

describe('KanbanBoard: zoom, edição e navegação', () => {
  it('clicar num cartão abre a folha, sempre como edição e nunca como criação', async () => {
    const w = mountBoard({ tasks: [task('a')] });
    await w.find('[data-task-id="a"]').trigger('click');
    expect(zoom.zoomIntoTask).toHaveBeenCalledTimes(1);
    expect(zoom.zoomIntoTask.mock.calls[0]![1]).toMatchObject({ _id: 'a' });
  });

  it('uma tarefa inicial abre em zoom: sem id é criação, com id é edição', async () => {
    const w = mountBoard({ tasks: [], initialZoomedTask: { name: 'nova' } });
    await vi.waitFor(() => expect(w.emitted('zoom-in')).toHaveLength(1));
    expect(w.find('.zoomed-task-paper').exists()).toBe(true);
    expect(zoomedPaper(w).props('create')).toBe(true);
    expect(zoomedPaper(w).props('zoomed')).toBe(true);

    await w.setProps({ initialZoomedTask: { _id: 'x', name: 'existente' } });
    await vi.waitFor(() => expect(w.emitted('zoom-in')).toHaveLength(2));
    expect(zoomedPaper(w).props('create')).toBe(false);
  });

  it('com uma folha em zoom o quadro trava: não arrasta, não solta e esconde as colunas', async () => {
    const setStatus = vi.spyOn(useTaskStore(), 'setTaskStatus');
    const w = mountBoard({ tasks: [task('a')], initialZoomedTask: { _id: 'a', name: 'aberta' } });
    await vi.waitFor(() => expect(w.classes()).toContain('locked'));
    expect(w.find('.kanban-columns').classes()).toContain('kanban-columns-hidden');

    expect(fireDrag(handleOf(w, 'a').element, 'dragstart')).toBe(true);
    expect(audio.playParchmentDragSound).not.toHaveBeenCalled();

    await drop(w, 'doing', 'a');
    expect(setStatus).not.toHaveBeenCalled();
  });

  it('salvar toca a pena e excluir toca a folha rasgando, só quando o servidor aceitou', async () => {
    const w = mountBoard({ tasks: [], initialZoomedTask: { _id: 'x', name: 'aberta' } });
    await vi.waitFor(() => expect(w.find('.zoomed-task-paper').exists()).toBe(true));
    const paper = zoomedPaper(w);

    actions.handleEdit.mockResolvedValueOnce(false);
    paper.vm.$emit('edit-task', { _id: 'x', name: 'novo nome' });
    await flushPromises();
    expect(audio.playQuillScratchSound).not.toHaveBeenCalled();
    actions.handleEdit.mockResolvedValueOnce(true);
    paper.vm.$emit('edit-task', { _id: 'x', name: 'novo nome' });
    await flushPromises();
    expect(audio.playQuillScratchSound).toHaveBeenCalledTimes(1);
    expect(actions.handleEdit).toHaveBeenCalledWith({ _id: 'x', name: 'novo nome' });

    paper.vm.$emit('delete-task', 'x');
    expect(actions.handleDelete).toHaveBeenCalledWith('x', expect.any(Function));
    // a folha só rasga quando a tarefa saiu de verdade
    expect(audio.playPaperTearSound).not.toHaveBeenCalled();
    actions.handleDelete.mock.calls[0]![1]();
    expect(audio.playPaperTearSound).toHaveBeenCalledTimes(1);

    paper.vm.$emit('close');
    expect(zoom.zoomOutTask).toHaveBeenCalledTimes(1);
  });

  it('navegar para outra tarefa troca a folha aberta; um id desconhecido não faz nada', async () => {
    const w = mountBoard({
      tasks: [task('a'), task('b')],
      initialZoomedTask: { _id: 'a', name: 'aberta' },
    });
    await vi.waitFor(() => expect(w.find('.zoomed-task-paper').exists()).toBe(true));
    const paper = () => zoomedPaper(w);

    paper().vm.$emit('navigate-task', 'b');
    await nextTick();
    expect(paper().props('task')).toMatchObject({ _id: 'b' });
    expect(w.emitted('zoom-in')!.length).toBeGreaterThanOrEqual(2);

    paper().vm.$emit('navigate-task', 'nao-existe');
    await nextTick();
    expect(paper().props('task')).toMatchObject({ _id: 'b' });
  });

  it('navegar para o contexto de um projeto ou da EAP leva à biblioteca com o foco certo', async () => {
    const original = window.location;
    Object.defineProperty(window, 'location', {
      value: { href: '' },
      writable: true,
      configurable: true,
    });
    try {
      const w = mountBoard({
        tasks: [],
        projects: [{ _id: 'p9', name: 'Chinês', color: '#1f3a5f' }],
        initialZoomedTask: { _id: 'x', name: 'aberta' },
      });
      await vi.waitFor(() => expect(w.find('.zoomed-task-paper').exists()).toBe(true));
      const paper = zoomedPaper(w);

      paper.vm.$emit('navigate-context', { level: 'objective', projectId: 'Chinês' });
      expect(window.location.href).toBe('/projects?projectId=p9&focus=objective&from=task-lineage');

      paper.vm.$emit('navigate-context', { level: 'wbs', projectId: 'Chinês', wbsNodeId: 'n1' });
      expect(window.location.href).toBe(
        '/projects?projectId=p9&wbsNodeId=n1&focus=wbs&from=task-lineage',
      );

      window.location.href = '';
      paper.vm.$emit('navigate-context', { level: 'project', projectId: 'Outro' }); // projeto desconhecido
      expect(window.location.href).toBe('');
    } finally {
      Object.defineProperty(window, 'location', { value: original, writable: true, configurable: true });
    }
  });
});

describe('KanbanBoard: hábitos e feedback de conclusão', () => {
  it('completar ou pular um hábito do quadro avisa e emite o evento; hábito desconhecido é ignorado', async () => {
    const w = mountBoard({ tasks: [task('h', { microTaskType: 'habit' })] });
    const paper = w.findAllComponents({ name: 'Paper' })[0]!;

    paper.vm.$emit('habit-complete', 'h');
    await vi.waitFor(() => expect(w.emitted('habit-completed')).toHaveLength(1));
    expect(w.emitted('habit-completed')![0]![0]).toMatchObject({ habitId: 'h' });
    expect(snack(w)).toBe('🎉 Hábito completado!');

    paper.vm.$emit('habit-skip', 'h');
    await vi.waitFor(() => expect(w.emitted('habit-skipped')).toHaveLength(1));
    expect(snack(w)).toBe('⏭️ Hábito pulado! Streak não quebrada.');

    paper.vm.$emit('habit-complete', 'fantasma');
    await nextTick();
    expect(w.emitted('habit-completed')).toHaveLength(1);
  });

  it('confirmar o feedback fecha o modal, avisa o pai e repassa a ação escolhida', async () => {
    vi.spyOn(useTaskStore(), 'setTaskStatus').mockResolvedValue({ success: true } as any);
    const w = mountBoard({ tasks: [task('a', { status: 'doing' })] });
    await drop(w, 'done', 'a');
    await vi.waitFor(() =>
      expect(w.findComponent({ name: 'CompletionFeedbackModal' }).props('isOpen')).toBe(true),
    );

    w.findComponent({ name: 'CompletionFeedbackModal' }).vm.$emit('confirmed', {
      action: 'raise-impediment',
      note: 'travou',
    });
    await nextTick();

    expect(w.findComponent({ name: 'CompletionFeedbackModal' }).props('isOpen')).toBe(false);
    const moved = w.emitted('task-moved')!;
    expect(moved[moved.length - 1]![0]).toMatchObject({
      taskId: 'a',
      toStatus: 'done',
      feedback: { note: 'travou' },
    });
    expect(w.emitted('feedback-action')![0]![0]).toMatchObject({
      taskId: 'a',
      action: 'raise-impediment',
    });
    expect(snack(w)).toBe('Impedimento registrado no feedback.');
  });

  it('o feedback de dependência tem a própria mensagem, e sem ação não há evento de ação', async () => {
    vi.spyOn(useTaskStore(), 'setTaskStatus').mockResolvedValue({ success: true } as any);
    const w = mountBoard({ tasks: [task('a', { status: 'doing' }), task('b', { status: 'doing' })] });
    const modal = () => w.findComponent({ name: 'CompletionFeedbackModal' });

    await drop(w, 'done', 'a');
    await vi.waitFor(() => expect(modal().props('isOpen')).toBe(true));
    modal().vm.$emit('confirmed', { action: 'notify-dependency' });
    await nextTick();
    expect(snack(w)).toBe('Dependência marcada no feedback.');

    await drop(w, 'done', 'b');
    await vi.waitFor(() => expect(modal().props('isOpen')).toBe(true));
    modal().vm.$emit('confirmed', {});
    await nextTick();
    expect(w.emitted('feedback-action')).toHaveLength(1);
    expect(snack(w)).toBe('✓ Feedback registrado! Tarefa concluída com sucesso.');
  });
});
