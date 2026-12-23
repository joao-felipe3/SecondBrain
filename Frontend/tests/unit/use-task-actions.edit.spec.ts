import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTaskActions } from '~/features/tasks/composables/useTaskActions';

const store = vi.hoisted(() => ({
  createTask: vi.fn(),
  createMicroTask: vi.fn(),
  createHabit: vi.fn(),
  updateTask: vi.fn(),
  updateHabitSeries: vi.fn(),
}));
const notify = vi.hoisted(() => vi.fn());
vi.mock('~/composables/ui/useNotice', () => ({ notify }));
vi.mock('~/stores/task', () => ({ useTaskStore: () => store }));

const setup = (create = false) => {
  const zoomOutTask = vi.fn();
  const actions = useTaskActions({
    emit: vi.fn(),
    zoomOutTask,
    createRef: ref(false),
    create: ref(create),
  });
  return { actions, zoomOutTask };
};

beforeEach(() => [notify, ...Object.values(store)].forEach((fn) => fn.mockReset()));

describe('useTaskActions - editar', () => {
  it('tarefa com _id: atualiza, não cria', async () => {
    const { actions } = setup();
    await actions.handleEdit({ _id: 'a', name: 'x' } as any);
    expect(store.updateTask).toHaveBeenCalledWith('a', expect.objectContaining({ name: 'x' }));
    expect(store.createTask).not.toHaveBeenCalled();
  });

  it('a API devolve só `id`: editar continua atualizando (antes criava uma duplicata)', async () => {
    const { actions } = setup();
    await actions.handleEdit({ id: 'a', name: 'x' } as any);
    expect(store.updateTask).toHaveBeenCalledWith('a', expect.anything());
    expect(store.createTask).not.toHaveBeenCalled();
  });

  it('tarefa nova (sem id) ou em modo de criação: cria, sem mandar id', async () => {
    const { actions } = setup();
    await actions.handleEdit({ _id: null, name: 'nova' } as any);
    expect(store.createTask).toHaveBeenCalledTimes(1);
    expect(store.createTask.mock.calls[0]![0]).not.toHaveProperty('_id');
    expect(store.updateTask).not.toHaveBeenCalled();

    store.createTask.mockReset();
    await setup(true).actions.handleEdit({ id: 'a', name: 'forçado' } as any);
    expect(store.createTask).toHaveBeenCalledTimes(1);
    expect(store.createTask.mock.calls[0]![0]).not.toHaveProperty('id');
  });
});

describe('useTaskActions - editar um hábito', () => {
  const habit = (extra = {}) =>
    ({
      _id: 'h1',
      name: 'Alongar',
      parentRecurringId: 'series-1',
      recurringRule: { frequency: 'daily' },
      habitReminder: { enabled: false },
      ...extra,
    }) as any;

  it('só esta vez: atualiza a ocorrência, sem a repetição nem o lembrete', async () => {
    const { actions, zoomOutTask } = setup();
    await actions.handleEdit(habit({ seriesScope: 'one' }));
    expect(store.updateTask).toHaveBeenCalledWith('h1', {
      _id: 'h1',
      name: 'Alongar',
      parentRecurringId: 'series-1',
    });
    expect(store.updateHabitSeries).not.toHaveBeenCalled();
    expect(zoomOutTask).toHaveBeenCalled();
  });

  it('toda a série: usa a edição da série, com a repetição, e sem o campo da tela', async () => {
    store.updateHabitSeries.mockResolvedValue({ success: true });
    const { actions, zoomOutTask } = setup();
    await actions.handleEdit(habit({ seriesScope: 'series' }));
    const [id, sent] = store.updateHabitSeries.mock.calls[0]!;
    expect(id).toBe('h1');
    expect(sent).toMatchObject({ recurringRule: { frequency: 'daily' } });
    expect(sent).not.toHaveProperty('seriesScope');
    expect(store.updateTask).not.toHaveBeenCalled();
    expect(zoomOutTask).toHaveBeenCalled();
  });

  it('recusado pelo servidor: avisa e deixa a folha aberta', async () => {
    store.updateHabitSeries.mockResolvedValue({ success: false });
    const edit = setup();
    await edit.actions.handleEdit(habit({ seriesScope: 'series' }));
    expect(edit.zoomOutTask).not.toHaveBeenCalled();

    store.createHabit.mockResolvedValue(null);
    const create = setup(true);
    await create.actions.handleEdit({ name: 'Novo', microTaskType: 'habit' } as any);
    expect(create.zoomOutTask).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledTimes(2);
  });
});
