// Liga os avisos ao vivo do Backend (Fase 7, Onda C). Só no navegador.
import { watch } from 'vue';
import { sessionLocked } from '~/composables/api/session';
import {
  retryLiveUpdates,
  reviveLiveUpdates,
  startLiveUpdates,
} from '~/composables/live/useLiveUpdates';
import { registerLiveStores } from '~/composables/live/liveStores';
import { getUserId } from '~/composables/utils/userId';
import { useSettings } from '~/composables/useSettings';
import { usePlayerStore } from '~/stores/player';

export default defineNuxtPlugin((nuxtApp) => {
  const config = useRuntimeConfig();
  const apiBase = config.public.apiBase || 'http://localhost:3000';

  registerLiveStores();
  watch(sessionLocked, (locked) => {
    if (!locked) retryLiveUpdates();
  });
  nuxtApp.hook('app:mounted', () => {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible' || !reviveLiveUpdates()) return;
      // as preferências e o herói não têm aviso próprio
      void useSettings().fetchSettings();
      void usePlayerStore().load();
    });
    startLiveUpdates(`${apiBase}/events/stream?userId=${encodeURIComponent(getUserId())}`);
  });
});
