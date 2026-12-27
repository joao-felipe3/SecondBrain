// Uma gravação com o motivo da falha à vista.
import { ref } from 'vue';
import { toApiError } from '~/composables/api/http';

export function useAttempt() {
  const busy = ref(false);
  const error = ref('');
  /** Conta as falhas. Como `key` de um campo, faz ele voltar ao que está salvo. */
  const failures = ref(0);

  /** `false` se não deu, com o motivo em `error`. */
  async function attempt(action: () => Promise<unknown>): Promise<boolean> {
    busy.value = true;
    error.value = '';
    try {
      await action();
      return true;
    } catch (err: unknown) {
      error.value = toApiError(err).serverMessage || 'Não foi possível salvar agora. Tente de novo.';
      failures.value += 1;
      return false;
    } finally {
      busy.value = false;
    }
  }

  return { busy, error, failures, attempt };
}
