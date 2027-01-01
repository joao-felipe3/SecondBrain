import { computed, onBeforeUnmount, ref } from 'vue';
import { notify } from '~/composables/ui/useNotice';

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

interface AppVoice {
  /** Abre o ditado do Android por cima do app. Vazio quando a pessoa desiste. */
  listen(): Promise<{ text: string }>;
}

/** A ponte do app Android, ou `undefined` no navegador e num APK antigo. */
const appVoice = (): AppVoice | undefined =>
  (globalThis as { Capacitor?: { Plugins?: { Voice?: AppVoice } } }).Capacitor?.Plugins?.Voice;

/** Ditado pela voz: o do Android, no app, ou o do navegador, nos que têm. */
export function useDictation(onText: (text: string) => void) {
  const listening = ref(false);
  let active: Recognition | null = null;

  function recognizer(): (new () => Recognition) | undefined {
    if (typeof window === 'undefined') return undefined;
    const w = window as unknown as Record<string, unknown>;
    return (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => Recognition) | undefined;
  }

  const voiceSupported = computed(() => Boolean(appVoice() ?? recognizer()));

  function stop() {
    active?.stop();
    listening.value = false;
  }

  async function listenInApp(voice: AppVoice) {
    listening.value = true;
    try {
      const { text } = await voice.listen();
      if (text) onText(text);
    } catch {
      notify('Este celular não tem ditado por voz. Use o microfone do teclado.', 'error');
    } finally {
      listening.value = false;
    }
  }

  function toggleVoice() {
    const voice = appVoice();
    // a janela do Android cobre o app: quem para o ditado é ela
    if (voice) return listening.value ? undefined : void listenInApp(voice);
    if (listening.value) return stop();
    const Ctor = recognizer();
    if (!Ctor) return;
    active = new Ctor();
    active.lang = 'pt-BR';
    active.interimResults = false;
    active.onresult = (ev) => {
      const text = ev.results?.[0]?.[0]?.transcript ?? '';
      if (text) onText(text);
    };
    active.onend = () => {
      listening.value = false;
      active = null;
    };
    listening.value = true;
    active.start();
  }

  onBeforeUnmount(stop);

  return { listening, voiceSupported, toggleVoice };
}
