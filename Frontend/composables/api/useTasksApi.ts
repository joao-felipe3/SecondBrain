// composables/api/useTasksApi.ts
import { useApi, useApiResource } from './useApi';
import type { ApiBody } from '~/types/api';
import type { HabitsDashboard } from '~/stores/task.read';
import type { Task, TaskLike } from '~/models/Task';

export const useTasksApi = () => {
  const resource = useApiResource<Task>('/tasks');

  const concludeTask = async (taskId: string) => {
    const { patch } = useApi(`/tasks/${taskId}/conclude`);
    return patch({});
  };

  const incrementPomodoro = async (taskId: string) => {
    const { patch } = useApi(`/tasks/${taskId}/increment-pomodoro`);
    return patch({});
  };

  const updatePertEstimate = async (taskId: string, estimate: ApiBody<'PertEstimateDto'>) => {
    const { post } = useApi(`/tasks/${taskId}/pert-estimate`);
    return post(estimate);
  };

  const createBulkTasks = async (tasks: TaskLike[]) => {
    const { post } = useApi('/tasks/bulk');
    return post({ tasks });
  };

  const createMicroTask = async (payload: TaskLike) => {
    const { post } = useApi('/tasks/micro');
    return post(payload);
  };

  // a rota é PATCH /tasks/:id/status com { status, toOrder }; antes apontava para /move com { targetStatus,
  // newOrder }, que não existe (o tipo gerado do OpenAPI mostrou, F-02)
  const moveTaskStatus = async (taskId: string, payload: ApiBody<'MoveTaskStatusDto'>) => {
    const { patch } = useApi(`/tasks/${taskId}/status`);
    return patch(payload);
  };

  const fetchHabitsDashboard = async (projectId?: string) => {
    const endpoint = projectId
      ? `/habits/dashboard?projectId=${encodeURIComponent(projectId)}`
      : '/habits/dashboard';
    const { get } = useApi(endpoint);
    return get<HabitsDashboard>();
  };

  return {
    ...resource,
    concludeTask,
    incrementPomodoro,
    updatePertEstimate,
    createBulkTasks,
    createMicroTask,
    moveTaskStatus,
    fetchHabitsDashboard,
  };
};
