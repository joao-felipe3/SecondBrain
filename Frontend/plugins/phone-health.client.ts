// No app Android, lê o sono ao abrir e ao voltar para o app (ADR-048).
import { phoneHealth, usePhoneHealth } from '~/composables/utils/phoneHealth';

export default defineNuxtPlugin((nuxtApp) => {
  if (!phoneHealth()) return;
  const { sync } = usePhoneHealth();
  nuxtApp.hook('app:mounted', () => void sync());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void sync();
  });
});
