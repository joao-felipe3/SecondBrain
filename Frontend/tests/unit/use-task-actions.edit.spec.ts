import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTaskActions } from '~/features/tasks/composables/useTaskActions';

const store = vi.hoisted(() => ({
  createTask: vi.fn(),
  createMicroTask: vi.fn(),
  createHabit: vi.fn(),
  updateTask: vi.fn(),
}));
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

beforeEach(() => Object.values(store).forEach((fn) => fn.mockReset()));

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
