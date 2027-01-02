import type { Task } from '~/models/Task';
import { isRecurringTemplate } from '~/stores/task.helpers';

/**
 * Store de tarefas, parte de leitura: o estado e os getters (lista, filtros, hábitos). As ações (criar, mover,
 * concluir) ficam em `task.ts`, que monta a store com estas peças (F-04 da Fase 7).
 */

/** Um hábito (a série inteira) no painel: sequência, aderência e situação. */
export interface HabitSummary {
  /** Id da série (`parentRecurringId` das ocorrências). */
  id: string;
  /** A ocorrência aberta, se houver. */
  taskId: string | null;
  name: string;
  status: string;
  state: 'active' | 'paused' | 'ended';
  currentStreak: number;
  longestStreak: number;
  aderencePercent: number;
  completedCount: number;
  skippedCount: number;
  missedCount: number;
  /** Só na meta semanal: a sequência e as falhas contam semanas. */
  week?: { done: number; goal: number };
  /** As últimas quatro semanas, só os dias em que houve algo. */
  days?: { day: string; status: 'done' | 'skipped' | 'missed' | 'pending' }[];
  lastCompletedDate: string | Date | null;
  deadline: string | Date | null;
}

export const taskState = () => ({
  tasks: [] as Task[],
  isLoading: false,
  lastLoadedAt: 0,
  habitsDashboard: null as null | {
    totalHabits: number;
    activeHabits: number;
    averageAderencePercent: number;
    streaksOver7Days: number;
    dueTodayCount: number;
    dueTodayHabits: Array<{
      id: string;
      name: string;
      deadline: string | Date | null;
    }>;
    habits: HabitSummary[];
  },
  /** O projeto do último painel pedido: atualizar o painel não pode trocar o filtro da tela. */
  habitsProjectId: undefined as string | undefined,
  isHabitsLoading: false,
});

export type TaskState = ReturnType<typeof taskState>;
export type HabitsDashboard = NonNullable<TaskState['habitsDashboard']>;

export const taskGetters = {
  activeTasks: (state: TaskState) =>
    state.tasks.filter((t) => !isRecurringTemplate(t) && !t.isConcluded),

  completedTasks: (state: TaskState) =>
    state.tasks.filter((t) => !isRecurringTemplate(t) && t.isConcluded),

  lateTasks: (state: TaskState) =>
    state.tasks.filter((t) => !isRecurringTemplate(t) && t.late && !t.isConcluded),

  getTaskById: (state: TaskState) => (id: string) => state.tasks.find((t) => t._id === id),

  tasksByProject: (state: TaskState) => (projectId: string) =>
    state.tasks.filter((t) => !isRecurringTemplate(t) && t.project === projectId),

  getMicroTasksForProject: (state: TaskState) => (projectId: string) =>
    state.tasks.filter((t) => !isRecurringTemplate(t) && t.project === projectId && !!t.microTaskType),

  /**
   * Sprint 2: Get completion percentage for a micro-task's checklist
   */
  getChecklistProgress: (state: TaskState) => (taskId: string) => {
    const task = state.tasks.find((t) => t._id === taskId);
    if (!task || !Array.isArray(task.checklist) || task.checklist.length === 0) {
      return 0;
    }

    const completed = task.checklist.filter((item) => typeof item === 'object' && item.completed).length;
    return Math.round((completed / task.checklist.length) * 100);
  },

  /**
   * Get tasks filtered by status and optionally by project, sorted by kanban order and priority
   */
  getTasksByStatus:
    (state: TaskState) => (status: 'todo' | 'doing' | 'review' | 'done', projectId?: string) => {
      let filtered = state.tasks.filter((t) => !isRecurringTemplate(t) && t.status === status);

      if (projectId) {
        filtered = filtered.filter((t) => t.project === projectId);
      }

      // Sort by kanbanOrder (if present), then by priority, then by createdAt
      return filtered.sort((a, b) => {
        if (a.kanbanOrder !== undefined && b.kanbanOrder !== undefined) {
          return a.kanbanOrder - b.kanbanOrder;
        }
        const priorityA = a.priority || 0;
        const priorityB = b.priority || 0;
        if (priorityA !== priorityB) return priorityB - priorityA;
        const dateA = new Date(a.createdAt || 0).getTime();
        const dateB = new Date(b.createdAt || 0).getTime();
        return dateB - dateA;
      });
    },

  /**
   * Get ancestor chain (lineage) of a task by walking up parent references
   */
  getLineage: (state: TaskState) => (taskId: string) => {
    const lineage: Task[] = [];
    let current = state.tasks.find((t) => t._id === taskId);

    while (current) {
      lineage.unshift(current);
      if (!current.parentTaskId) break;
      current = state.tasks.find((t) => t._id === current?.parentTaskId);
    }

    return lineage;
  },

  recurringTasks: (state: TaskState) =>
    state.tasks.filter(
      (task) =>
        !isRecurringTemplate(task) &&
        Boolean(task.recurringRule || task.parentRecurringId || task.microTaskType === 'habit'),
    ),

  habitDashboardHabits: (state: TaskState) => state.habitsDashboard?.habits || [],

  /**
   * Return habits optionally filtered by project or other simple filters
   */
  getHabits: (state: TaskState) => (filters?: { projectId?: string }) => {
    let list = state.tasks.filter(
      (t) =>
        !isRecurringTemplate(t) &&
        (t.microTaskType === 'habit' || Boolean(t.recurringRule) || Boolean(t.parentRecurringId)),
    );
    if (filters?.projectId) {
      list = list.filter((t) => t.project === filters.projectId);
    }
    return list;
  },

  /** O resumo de uma série, ou `null` se o painel ainda não chegou ou não a tem. */
  getHabitSummary: (state: TaskState) => (seriesId: string) =>
    state.habitsDashboard?.habits?.find((habit) => String(habit.id) === String(seriesId)) ?? null,

  /**
   * Return streak data for a recurring series from the dashboard if available
   */
  getStreakForHabit: (state: TaskState) => (parentRecurringId: string) => {
    if (!state.habitsDashboard || !Array.isArray(state.habitsDashboard.habits)) {
      return { currentStreak: 0, longestStreak: 0, aderencePercent: 0 };
    }
    const found = state.habitsDashboard.habits.find((h) => String(h.id) === String(parentRecurringId));
    if (!found) return { currentStreak: 0, longestStreak: 0, aderencePercent: 0 };
    return {
      currentStreak: found.currentStreak || 0,
      longestStreak: found.longestStreak || 0,
      aderencePercent: found.aderencePercent || 0,
    };
  },

  /**
   * Habits sorted by streak (descending)
   */
  getHabitsByStreak: (state: TaskState) => () => {
    const list = state.habitsDashboard?.habits ? state.habitsDashboard.habits.slice() : [];
    return list.sort((a, b) => (b.currentStreak || 0) - (a.currentStreak || 0));
  },
};
