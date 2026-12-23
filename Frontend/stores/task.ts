import { defineStore } from 'pinia';
import { toApiError } from '~/composables/api/http';
import { useApi } from '~/composables/api/useApi';
import { useTasksApi } from '~/composables/api/useTasksApi';
import { usePlayerStore } from '~/stores/player';
import type { Task } from '~/models/Task';
import { announcePostponed } from '~/composables/useTaskImpact';
import { scheduleCharacterRefresh } from '~/composables/useCharacter';
import { offerEffortFor } from '~/composables/useEffortPrompt';
import { offerLootFor } from '~/composables/useLoot';
import {
  cleanPayload,
  dedupeById,
  isRecurringTemplate,
  isRequestAborted,
  taskKey,
  withBothIds,
} from '~/stores/task.helpers';
import { taskGetters, taskState } from '~/stores/task.read';

/**
 * Store de tarefas: as ações (carregar, criar, mover, concluir, recorrência). O estado e os getters estão em
 * `task.read.ts`, e os auxiliares puros em `task.helpers.ts`.
 */

let loadTasksPromise: Promise<void> | null = null;

export const useTaskStore = defineStore('task', {
  state: taskState,

  getters: taskGetters,

  actions: {
    /** Entra na lista pelo id: se a tarefa já está lá (a lista carregada chegou antes), só é atualizada. */
    upsertTask(rawTask: Task) {
      const task = withBothIds(rawTask);
      const key = taskKey(task);
      const index = key ? this.tasks.findIndex((t) => taskKey(t) === key) : -1;
      if (index >= 0) this.tasks[index] = task;
      else this.tasks.push(task);
    },

    async loadTasks(force = false) {
      if (!force && this.tasks.length > 0 && Date.now() - this.lastLoadedAt < 30_000) {
        return;
      }
      if (loadTasksPromise) {
        return loadTasksPromise;
      }

      this.isLoading = true;
      const knownBeforeLoad = new Set(this.tasks.map(taskKey));
      loadTasksPromise = (async () => {
        try {
          const tasksApi = useTasksApi();
          const { data, error } = await tasksApi.list();

          if (!error) {
            // o que foi criado enquanto a lista vinha (a resposta é anterior a isso) não pode sumir, e o que
            // já veio na lista não pode entrar duas vezes
            const incoming = dedupeById((Array.isArray(data) ? data : []).map(withBothIds));
            const incomingIds = new Set(incoming.map(taskKey));
            const createdMeanwhile = this.tasks.filter(
              (t) => !knownBeforeLoad.has(taskKey(t)) && !incomingIds.has(taskKey(t)),
            );
            this.tasks = [...incoming, ...createdMeanwhile];
            this.lastLoadedAt = Date.now();
          } else if (!isRequestAborted(error)) {
            console.error('Erro ao carregar tarefas:', error);
          }
        } finally {
          this.isLoading = false;
          loadTasksPromise = null;
        }
      })();

      return loadTasksPromise;
    },

    async loadHabitsDashboard(projectId?: string) {
      this.isHabitsLoading = true;

      try {
        const tasksApi = useTasksApi();
        const { data, error } = await tasksApi.fetchHabitsDashboard(projectId);

        if (!error && data) {
          this.habitsDashboard = data;
          return data;
        }

        if (!isRequestAborted(error)) {
          console.error('Erro ao carregar dashboard de hábitos:', error);
        }

        return null;
      } finally {
        this.isHabitsLoading = false;
      }
    },

    async createTask(newTask: Partial<Task>) {
      const { post } = useApi('/tasks');
      const payload: any = cleanPayload({
        ...newTask,
        pomodorosPlanned:
          newTask.pomodorosPlanned === null || newTask.pomodorosPlanned === undefined
            ? 1
            : newTask.pomodorosPlanned,
      });

      const { data, error } = await post(payload);

      if (!error && data) {
        this.upsertTask(data);
        return data;
      } else {
        console.error('Erro ao criar tarefa:', error);
        return null;
      }
    },

    async createMicroTask(newTask: Partial<Task>) {
      const { post } = useApi('/tasks/micro');
      const payload: any = cleanPayload({
        ...newTask,
        pomodorosPlanned:
          newTask.pomodorosPlanned === null || newTask.pomodorosPlanned === undefined
            ? 1
            : newTask.pomodorosPlanned,
      });
      const { data, error } = await post(payload);

      if (!error && data) {
        this.upsertTask(data);
        return data;
      }

      console.error('Erro ao criar micro-tarefa:', error);
      return null;
    },

    async createHabit(newTask: Partial<Task>) {
      const payload: Partial<Task> = {
        ...newTask,
        microTaskType: 'habit',
        recurringRule: newTask.recurringRule || {
          frequency: 'daily',
          interval: 1,
          daysOfWeek: [],
          exceptions: [],
        },
      };

      const { post } = useApi('/tasks/habit/create');
      const cleaned: any = cleanPayload({
        ...payload,
        pomodorosPlanned:
          payload.pomodorosPlanned === null || payload.pomodorosPlanned === undefined
            ? 1
            : payload.pomodorosPlanned,
      });
      const { data, error } = await post(cleaned);

      if (!error && data) {
        this.upsertTask(data);
        return data;
      }

      console.error('Erro ao criar hábito:', error);
      return null;
    },

    async updateMicroTaskChecklist(id: string, checklist: Task['checklist']) {
      const { post } = useApi(`/tasks/${id}/checklist`);
      const { data, error } = await post({ checklist });

      if (!error && data) {
        const index = this.tasks.findIndex((t) => t._id === id);
        if (index !== -1) {
          this.tasks[index] = withBothIds(data);
        }
        return data;
      }

      console.error('Erro ao atualizar checklist da micro-tarefa:', error);
      return null;
    },

    /**
     * Sprint 2: Update a single checklist item by index
     */
    async updateMicroTaskChecklistItem(taskId: string, itemIndex: number, completed: boolean) {
      const { patch } = useApi(`/tasks/${taskId}/checklist/${itemIndex}`);
      const { data, error } = await patch({ completed });

      if (!error && data) {
        const taskIndex = this.tasks.findIndex((t) => t._id === taskId);
        if (taskIndex !== -1) {
          this.tasks[taskIndex] = withBothIds(data);
        }
        return data;
      }

      console.error('Erro ao atualizar item do checklist:', error);
      return null;
    },

    /**
     * Sprint 2: Update full checklist with new items
     */
    async updateMicroTaskChecklistFull(id: string, checklist: Task['checklist']) {
      const { post } = useApi(`/tasks/${id}/checklist`);
      const { data, error } = await post({ checklist });

      if (!error && data) {
        const index = this.tasks.findIndex((t) => t._id === id);
        if (index !== -1) {
          this.tasks[index] = withBothIds(data);
        }
        return data;
      }

      console.error('Erro ao atualizar checklist completo:', error);
      return null;
    },

    async updateTask(id: string, updatedData: Partial<Task>) {
      const postponesBefore = this.tasks.find((t) => taskKey(t) === String(id))?.postponeCount ?? 0;
      const { patch } = useApi(`/tasks/${id}`);
      const { data, error } = await patch(updatedData);

      if (!error && data) {
        // troca todas as cópias do mesmo id (uma lista com a tarefa repetida não deixa uma delas velha)
        const saved = withBothIds(data);
        this.tasks = this.tasks.map((t) => (taskKey(t) === String(id) ? saved : t));
        // o servidor conta o adiamento; se contou agora, avisa quem espera por esta tarefa
        if (updatedData.deadline && (saved.postponeCount ?? 0) > postponesBefore) {
          announcePostponed({ id: String(id), name: saved.name, deadline: saved.deadline });
        }
        return saved;
      } else {
        console.error('Erro ao atualizar tarefa:', error);
        return null;
      }
    },

    async deleteTask(id?: string) {
      const taskId = id?.trim();
      if (!taskId || taskId === 'undefined' || taskId === 'null') {
        console.error('Erro ao remover tarefa: identificador ausente.');
        return false;
      }

      const { remove } = useApi(`/tasks/item/${encodeURIComponent(taskId)}`);
      const { error } = await remove();

      if (!error) {
        this.tasks = this.tasks.filter((t) => (t._id || t.id) !== taskId);
        return true;
      } else {
        console.error('Erro ao remover tarefa:', error);
        return false;
      }
    },

    async concludeTask(id: string) {
      const { patch } = useApi(`/tasks/${id}/conclude`);
      const { data, error } = await patch();

      if (!error && data) {
        const index = this.tasks.findIndex((t) => t._id === id);
        if (index !== -1) {
          this.tasks[index] = withBothIds(data);
        }
        // a tarefa concluída rende XP no servidor: o herói e a ficha se atualizam sozinhos
        void usePlayerStore().refreshSoon();
        scheduleCharacterRefresh();
        // tarefa difícil ou de marco: a guilda oferece guardar o loot de conhecimento
        offerLootFor(data as unknown as Record<string, unknown>);
        void offerEffortFor(data as unknown as Record<string, unknown>);
        return data;
      } else {
        console.error('Erro ao concluir tarefa:', error);
        return null;
      }
    },

    async incrementPomodoro(id: string) {
      const { patch } = useApi(`/tasks/${id}/increment-pomodoro`);
      const { data, error } = await patch();

      if (!error && data) {
        const index = this.tasks.findIndex((t) => t._id === id);
        if (index !== -1) {
          this.tasks[index] = withBothIds(data);
        }
        return data;
      } else {
        console.error('Erro ao incrementar pomodoro:', error);
        return null;
      }
    },

    removeTaskById(id: string) {
      this.tasks = this.tasks.filter((t) => t._id !== id);
    },

    /**
     * Sprint 4: Move task to new Kanban status
     * If status='done': calls PATCH /tasks/:id/conclude (with checklist validation)
     * Otherwise: calls PATCH /tasks/:id/status
     */
    async setTaskStatus(id: string, toStatus: 'todo' | 'doing' | 'review' | 'done') {
      try {
        let data: Task | null = null;
        let error: any = null;

        if (toStatus === 'done') {
          // Moving to done = concluding the task
          const { patch } = useApi(`/tasks/${id}/conclude`);
          const result = await patch();
          data = result.data;
          error = result.error;
        } else {
          // Moving to other status
          const { patch } = useApi(`/tasks/${id}/status`);
          const result = await patch({ status: toStatus });
          data = result.data;
          error = result.error;
        }

        if (!error && data) {
          const index = this.tasks.findIndex((t) => (t._id || t.id) === id);
          if (index !== -1) {
            this.tasks[index] = withBothIds(data);
          }
          if (toStatus === 'done') {
            void usePlayerStore().refreshSoon(); // a tarefa concluída rende XP
            scheduleCharacterRefresh();
            offerLootFor(data as unknown as Record<string, unknown>);
            void offerEffortFor(data as unknown as Record<string, unknown>);
          }
          return { success: true, data };
        } else {
          const detailed = toApiError(error).message || 'Unknown error';
          console.error('Erro ao mover tarefa para status:', detailed, error);
          return { success: false, error: detailed };
        }
      } catch (err: any) {
        const detailed = toApiError(err).message || 'Unknown error';
        console.error('Erro ao setTaskStatus:', detailed, err);
        return { success: false, error: detailed };
      }
    },

    /**
     * Alias for setTaskStatus with better naming semantics
     */
    async moveTaskToStatus(id: string, toStatus: 'todo' | 'doing' | 'review' | 'done') {
      return this.setTaskStatus(id, toStatus);
    },

    async skipRecurringTask(id: string) {
      const { post } = useApi(`/tasks/${id}/skip`);
      const { data, error } = await post({});

      if (!error && data) {
        const index = this.tasks.findIndex((t) => t._id === id);
        if (index !== -1) {
          this.tasks[index] = withBothIds(data);
        }

        if (this.habitsDashboard?.habits) {
          const dashboardHabit = this.habitsDashboard.habits.find((habit) => habit.id === id);
          if (dashboardHabit) {
            dashboardHabit.status = data.status || dashboardHabit.status;
            dashboardHabit.currentStreak = Math.max(0, dashboardHabit.currentStreak);
          }
        }

        return { success: true, data };
      }

      console.error('Erro ao pular hábito:', error);
      return {
        success: false,
        error: toApiError(error).message || 'Unknown error',
      };
    },

    async updateRecurringRule(id: string, recurringRule: Task['recurringRule']) {
      const { patch } = useApi(`/tasks/${id}/recurring-rule`);
      const { data, error } = await patch({ recurringRule });

      if (!error && data) {
        const index = this.tasks.findIndex((t) => t._id === id);
        if (index !== -1) {
          this.tasks[index] = withBothIds(data);
        }

        return { success: true, data };
      }

      console.error('Erro ao atualizar regra recorrente:', error);
      return {
        success: false,
        error: toApiError(error).message || 'Unknown error',
      };
    },

    /**
     * Completa um hábito recorrente:
     * 1. Move o status para "done"
     * 2. Gera próxima ocorrência (se configurado no backend)
     * 3. Atualiza streak e aderência
     */
    async handleRecurringCompletion(id: string) {
      // Primeiro, mover para status "done"
      const moveResult = await this.setTaskStatus(id, 'done');
      if (!moveResult.success) {
        return moveResult;
      }

      // Se moveu com sucesso, tentar gerar próxima ocorrência
      const { post } = useApi(`/tasks/${id}/generate-next-occurrence`);
      const { data: nextOccurrence, error } = await post({});

      if (!error && nextOccurrence) {
        // Adicionar próxima ocorrência à lista de tasks
        this.upsertTask(nextOccurrence);

        // Atualizar aderência no dashboard se existir
        if (this.habitsDashboard?.habits) {
          const dashboardHabit = this.habitsDashboard.habits.find(
            (habit) => habit.id === id || habit.id === nextOccurrence.parentRecurringId,
          );
          if (dashboardHabit && nextOccurrence.streakData) {
            dashboardHabit.currentStreak = nextOccurrence.streakData.currentStreak || 0;
            dashboardHabit.aderencePercent = nextOccurrence.streakData.aderencePercent || 0;
          }
        }

        return {
          success: true,
          data: { completed: moveResult.data, nextOccurrence },
        };
      }

      // Se não conseguiu gerar próxima, ainda assim a conclusão foi bem-sucedida
      console.warn('Não foi possível gerar próxima ocorrência:', error?.message);
      return { success: true, data: moveResult.data };
    },

    async deleteRecurringSeries(parentRecurringId: string) {
      const { remove } = useApi(`/tasks/${parentRecurringId}?confirm=true`);
      const { error } = await remove();

      if (!error) {
        this.tasks = this.tasks.filter(
          (task) => task._id !== parentRecurringId && task.parentRecurringId !== parentRecurringId,
        );

        if (this.habitsDashboard?.habits) {
          this.habitsDashboard.habits = this.habitsDashboard.habits.filter(
            (habit) => habit.id !== parentRecurringId,
          );
        }

        return { success: true };
      }

      console.error('Erro ao remover série recorrente:', error);
      return {
        success: false,
        error: toApiError(error).message || 'Unknown error',
      };
    },
  },
});
