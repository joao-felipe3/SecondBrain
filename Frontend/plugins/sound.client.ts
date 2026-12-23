// O mudo da guilda é lembrado neste aparelho. Só depois da hidratação: a página veio do servidor com o som ligado, e o
// botão 🔊 não pode mudar antes de o Vue assumir.
import { restoreMuted } from '~/composables/audio/audioEngine';

export default defineNuxtPlugin((nuxtApp) => {
  nuxtApp.hook('app:suspense:resolve', restoreMuted);
});
