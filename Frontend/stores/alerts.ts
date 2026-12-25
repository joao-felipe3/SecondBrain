import { defineStore } from 'pinia';
import { useApi } from '~/composables/api/useApi';
import { useTaskStore } from '~/stores/task';
import type { AlertItem } from '~/models/Alert';

export const useAlertsStore = defineStore('alerts', {
  state: () => ({
    alerts: [] as AlertItem[],
    isLoading: false,
  }),

  getters: {
    /** Os alertas que ainda pedem ação: os de tarefas já concluídas saem da lista e do sino (seguem no banco). */
    activeAlerts: (state): AlertItem[] => {
      const concluded = new Set(
        useTaskStore()
          .tasks.filter((t) => t.isConcluded)
          .map((t) => String(t._id)),
      );
      return state.alerts.filter((a) => !a.task || !concluded.has(String(a.task)));
    },

    unreadCount(): number {
      return this.activeAlerts.filter((a) => !a.isRead).length;
    },
  },

  actions: {
    async loadAlerts(options?: { unreadOnly?: boolean }) {
      this.isLoading = true;
      try {
        const unread = options?.unreadOnly ? 'true' : 'false';
        const { get } = useApi(`/alerts?unread=${encodeURIComponent(unread)}`);
        const { data, error } = await get<AlertItem[]>();
        if (!error && data) {
          this.alerts = data;
        }
      } finally {
        this.isLoading = false;
      }
    },

    async markRead(id: string) {
      const { patch } = useApi(`/alerts/${id}/read`);
      const { data, error } = await patch<AlertItem>();
      if (!error && data) {
        const index = this.alerts.findIndex((a) => a._id === id);
        if (index !== -1) {
          this.alerts[index] = data;
        }
      }
    },
  },
});
