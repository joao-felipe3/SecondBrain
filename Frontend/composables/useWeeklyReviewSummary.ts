// Busca a retrospectiva e o ritmo dos projetos quando a revisão semanal abre (e de novo se o dia mudar).
import { ref, watch, type Ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import type { WeeklyReviewSummary } from '~/composables/utils/weeklyReviewSummary';

export function useWeeklyReviewSummary(open: Ref<boolean>, today: Ref<string>) {
  const summary = ref<WeeklyReviewSummary | null>(null);
  const loading = ref(false);
  const failed = ref(false);
  let requestId = 0;

  async function load() {
    const id = ++requestId;
    loading.value = true;
    failed.value = false;
    try {
      const params = new URLSearchParams({
        date: today.value,
        tzOffsetMinutes: String(new Date().getTimezoneOffset()),
        userId: getUserId(),
      });
      const { data, error } = await useApi(`/weekly-review?${params}`).get();
      if (id !== requestId) return;
      if (error || !data?.retrospective) {
        failed.value = true;
        summary.value = null;
      } else {
        summary.value = data as WeeklyReviewSummary;
      }
    } catch {
      if (id === requestId) {
        failed.value = true;
        summary.value = null;
      }
    } finally {
      if (id === requestId) loading.value = false;
    }
  }

  watch([open, today], ([isOpen]) => {
    if (isOpen) void load();
  });

  return { summary, loading, failed, reload: load };
}
