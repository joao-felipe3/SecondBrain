// Liga os avisos ao vivo do Backend (Fase 7, Onda C). Só no navegador.
import { watch } from 'vue';
import { sessionLocked } from '~/composables/api/session';
import { retryLiveUpdates, startLiveUpdates } from '~/composables/live/useLiveUpdates';
import { registerLiveStores } from '~/composables/live/liveStores';
import { getUserId } from '~/composables/utils/userId';

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const apiBase = config.public.apiBase || 'http://localhost:3000';

  registerLiveStores();
  watch(sessionLocked, (locked) => {
    if (!locked) retryLiveUpdates();
  });
  nuxtApp.hook('app:mounted', () => {
    startLiveUpdates(`${apiBase}/events/stream?userId=${encodeURIComponent(getUserId())}`);
  });
});
