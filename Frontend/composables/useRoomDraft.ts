import { ref } from 'vue';

/**
 * O que foi escrito na captura de fora e vai para o Quarto. Espera só na memória, até a pessoa destrancar;
 * `null` quer dizer que ela não veio da captura.
 */
const draft = ref<string | null>(null);

export function useRoomDraft() {
  return {
    carry(text: string) {
      draft.value = text.trim();
    },
    /** Entrega o texto uma vez só. */
    take(): string | null {
      const text = draft.value;
      draft.value = null;
      return text;
    },
  };
}
