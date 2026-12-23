// Há crônica que o usuário ainda não abriu? A última vista fica no navegador, na chave `chronicles-last-seen`.
import { onMounted, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { getUserId } from '~/composables/utils/userId';

export function useNewChronicle() {
  const { get } = useApiFetch();
  const hasNewChronicle = ref(false);

  onMounted(async () => {
    try {
      const res = await get<{
        hasRecentBardChronicle?: boolean;
        entries?: Array<{ _id?: string; createdAt?: string; periodEnd?: string }>;
      }>(`/chronicles/${encodeURIComponent(getUserId())}?limit=5`);
      const latest = res?.entries?.[0];
      const latestKey = latest?._id || latest?.createdAt || latest?.periodEnd || '';
      const seenKey =
        typeof localStorage !== 'undefined' ? localStorage.getItem('chronicles-last-seen') || '' : '';
      hasNewChronicle.value = Boolean(
        latestKey &&
        latestKey !== seenKey &&
        (res?.hasRecentBardChronicle || (res?.entries?.length ?? 0) > 0),
      );
    } catch {
      // offline em testes unitários
    }
  });

  return { hasNewChronicle };
}
