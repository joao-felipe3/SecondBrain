// Instalar o app no aparelho (Fase 17, item 15). O navegador avisa quando dá para instalar, e o aviso fica guardado
// para o botão das configurações: o app não abre faixa nenhuma por conta própria.
import { computed, ref } from 'vue';

interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const offer = ref<InstallPromptEvent | null>(null);
const installed = ref(false);
const manual = ref(false);

/** O iPhone e o iPad não têm o aviso: a instalação é pelo menu de compartilhar. */
export const isApple = (nav: Navigator) =>
  /iphone|ipad|ipod/i.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);

/** O app já está aberto pelo ícone, fora do navegador? */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches === true ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** Começa a ouvir o navegador. Chamado uma vez, cedo: o aviso vem logo depois de a página abrir. */
export function watchInstallOffer(): void {
  installed.value = isStandalone();
  manual.value = !installed.value && isApple(window.navigator);
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    offer.value = event as InstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    offer.value = null;
    installed.value = true;
  });
}

export function useInstallApp() {
  async function install(): Promise<void> {
    const event = offer.value;
    if (!event) return;
    // o navegador só deixa usar cada aviso uma vez
    offer.value = null;
    await event.prompt();
    if ((await event.userChoice).outcome === 'accepted') installed.value = true;
  }

  return {
    /** `button`: dá para instalar por aqui. `steps`: só pelo menu do navegador (iPhone). `null`: nada a oferecer. */
    way: computed(() => {
      if (installed.value) return null;
      if (offer.value) return 'button' as const;
      return manual.value ? ('steps' as const) : null;
    }),
    install,
  };
}
