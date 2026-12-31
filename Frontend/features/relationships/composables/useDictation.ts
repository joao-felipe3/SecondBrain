import { computed, onBeforeUnmount, ref } from 'vue';

interface Recognition {
  lang: string;
  interimResults: boolean;
  onresult: (ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
}

/** Ditado pela voz, nos navegadores que têm. O app do celular não tem: lá, o microfone do teclado faz isso. */
export function useDictation(onText: (text: string) => void) {
  const listening = ref(false);
  let active: Recognition | null = null;

  function recognizer(): (new () => Recognition) | undefined {
    if (typeof window === 'undefined') return undefined;
    const w = window as unknown as Record<string, unknown>;
    return (w.SpeechRecognition || w.webkitSpeechRecognition) as (new () => Recognition) | undefined;
  }

  const voiceSupported = computed(() => Boolean(recognizer()));

  function stop() {
    active?.stop();
    listening.value = false;
  }

  function toggleVoice() {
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
