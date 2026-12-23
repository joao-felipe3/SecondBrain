import { ref } from 'vue';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useTaskActions } from '~/features/tasks/composables/useTaskActions';

const taskStoreMock = vi.hoisted(() => ({
  deleteTask: vi.fn(),
}));

vi.mock('~/stores/task', () => ({
  useTaskStore: () => taskStoreMock,
}));

const confirmTaskDeletion = vi.hoisted(() => vi.fn());
vi.mock('~/composables/useTaskImpact', () => ({ confirmTaskDeletion }));

describe('useTaskActions - deletion', () => {
  beforeEach(() => {
    taskStoreMock.deleteTask.mockReset();
    confirmTaskDeletion.mockReset().mockResolvedValue(true);
  });

  it('answering "no" keeps the task open and untouched', async () => {
    confirmTaskDeletion.mockResolvedValue(false);
    const emit = vi.fn();
    const zoomOutTask = vi.fn();
    const onConfirmed = vi.fn();
    const actions = useTaskActions({ emit, zoomOutTask, createRef: ref(false), create: ref(false) });

    await actions.handleDelete('task-1', onConfirmed);

    expect(onConfirmed).not.toHaveBeenCalled();
    expect(zoomOutTask).not.toHaveBeenCalled();
    expect(taskStoreMock.deleteTask).not.toHaveBeenCalled();
    expect(emit).not.toHaveBeenCalled();
  });

  it('does not remove the task from the view when the API deletion fails', async () => {
    const emit = vi.fn();
    const zoomOutTask = vi.fn().mockResolvedValue(undefined);
    taskStoreMock.deleteTask.mockResolvedValue(false);
    const actions = useTaskActions({
      emit,
      zoomOutTask,
      createRef: ref(false),
      create: ref(false),
    });

    await actions.handleDelete('task-1');

    expect(taskStoreMock.deleteTask).toHaveBeenCalledWith('task-1');
    expect(emit).not.toHaveBeenCalled();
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
