import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTaskActions } from '~/features/tasks/composables/useTaskActions';

const taskStoreMock = vi.hoisted(() => ({
  deleteTask: vi.fn(),
  loadTasks: vi.fn(),
}));
const api = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('~/composables/api/useApi', () => ({
  useApi: (path: string) => ({ post: (body: unknown) => api.post(path, body) }),
}));

vi.mock('~/stores/task', () => ({
  useTaskStore: () => taskStoreMock,
}));

const confirmTaskDeletion = vi.hoisted(() => vi.fn());
const notify = vi.hoisted(() => vi.fn());
vi.mock('~/composables/ui/useNotice', () => ({
  notify,
  dismissNotice: vi.fn(),
  withdrawNotice: vi.fn(),
}));
vi.mock('~/composables/useTaskImpact', () => ({ confirmTaskDeletion }));

describe('useTaskActions - deletion', () => {
  beforeEach(() => {
    taskStoreMock.deleteTask.mockReset();
    notify.mockReset();
    confirmTaskDeletion.mockReset().mockResolvedValue(true);
  });

  it('answering "no" keeps the task open and untouched', async () => {
    confirmTaskDeletion.mockResolvedValue(false);
    const emit = vi.fn();
    const zoomOutTask = vi.fn();
    const onDeleted = vi.fn();
    const actions = useTaskActions({ emit, zoomOutTask, createRef: ref(false), create: ref(false) });

    await actions.handleDelete('task-1', onDeleted);

    expect(onDeleted).not.toHaveBeenCalled();
    expect(zoomOutTask).not.toHaveBeenCalled();
    expect(taskStoreMock.deleteTask).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('when the API deletion fails: warns, keeps the sheet open and plays nothing', async () => {
    const emit = vi.fn();
    const onDeleted = vi.fn();
    const zoomOutTask = vi.fn().mockResolvedValue(undefined);
    taskStoreMock.deleteTask.mockResolvedValue(false);
    const actions = useTaskActions({
      emit,
      zoomOutTask,
      createRef: ref(false),
      create: ref(false),
    });

    await actions.handleDelete('task-1', onDeleted);

    expect(taskStoreMock.deleteTask).toHaveBeenCalledWith('task-1');
    expect(emit).not.toHaveBeenCalled();
    expect(zoomOutTask).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('excluir'), 'error');
  });

  it('plays the tear and closes the sheet only after the server deleted it', async () => {
    const emit = vi.fn();
    const zoomOutTask = vi.fn();
    const onDeleted = vi.fn();
    let finish: (deleted: boolean) => void = () => {};
    taskStoreMock.deleteTask.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const actions = useTaskActions({ emit, zoomOutTask, createRef: ref(false), create: ref(false) });

    const pending = actions.handleDelete('task-1', onDeleted);
    await vi.waitFor(() => expect(taskStoreMock.deleteTask).toHaveBeenCalled());
    expect(onDeleted).not.toHaveBeenCalled();
    finish(true);
    await pending;

    expect(onDeleted).toHaveBeenCalledTimes(1);
    expect(zoomOutTask).toHaveBeenCalledTimes(1);
    expect(emit).toHaveBeenCalledWith('remove-last-task', 'task-1');

    // a folha está na lixeira: o aviso a traz de volta
    const [text, , options] = notify.mock.lastCall!;
    expect(text).toContain('lixeira');
    api.post.mockResolvedValue({ data: { id: 'task-1' }, error: null });
    options.action.run();
    await vi.waitFor(() => expect(taskStoreMock.loadTasks).toHaveBeenCalledWith(true));
    expect(api.post).toHaveBeenCalledWith('/task-archive/task-1/restore', {});
  });

  it('does not close the task or call the API when the id is missing', async () => {
    const emit = vi.fn();
    const zoomOutTask = vi.fn();
    const actions = useTaskActions({
      emit,
      zoomOutTask,
      createRef: ref(false),
      create: ref(false),
    });
    vi.spyOn(console, 'error').mockImplementation(() => {});

    await actions.handleDelete(undefined);

    expect(zoomOutTask).not.toHaveBeenCalled();
    expect(taskStoreMock.deleteTask).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });
});
