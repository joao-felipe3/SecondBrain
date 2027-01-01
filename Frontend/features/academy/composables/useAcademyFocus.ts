import { ref, type Ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import type {
  CopingIntervention,
  LogStudySessionPayload,
  LogStudySessionResponse,
  ModuleStudyState,
  RequestCopingPayload,
  RequestCopingResponse,
} from '../academy-focus.types';

export function useAcademyFocus() {
  const { get, patch, post } = useApiFetch();

  const state = ref<ModuleStudyState | null>(null);
  const intervention = ref<CopingIntervention | null>(null);

  const loadingState = ref(false);
  const savingNotes = ref(false);
  const loggingSession = ref(false);
  const loadingCoping = ref(false);

  const notice = ref<string | null>(null);
  const error = ref<string | null>(null);

  async function runAction<T>(
    flag: Ref<boolean>,
    fallbackMessage: string,
    fn: () => Promise<T>,
  ): Promise<T | null> {
    flag.value = true;
    error.value = null;
    try {
      return await fn();
    } catch (err) {
      error.value = apiErrorMessage(err, fallbackMessage);
      return null;
    } finally {
      flag.value = false;
    }
  }

  function loadStudyState(trackId: string, moduleId: string) {
    return runAction(loadingState, 'Não foi possível carregar os dados de foco do módulo.', async () => {
      const res = await get<ModuleStudyState>(
        `/academy/tracks/${trackId}/modules/${moduleId}/study-state`,
      );
      state.value = res;
      return res;
    });
  }

  // sem aviso no topo: a gravação é automática e o botão das notas já mostra o estado
  function saveQuickNotes(trackId: string, moduleId: string, notes: string) {
    return runAction(savingNotes, 'Não foi possível salvar suas notas rápidas.', async () => {
      const res = await patch<{ quickNotes: string }>(
        `/academy/tracks/${trackId}/modules/${moduleId}/notes`,
        { notes },
      );
      if (state.value && state.value.moduleId === moduleId) {
        state.value = { ...state.value, quickNotes: res.quickNotes };
      }
      return res;
    });
  }

  function logSession(trackId: string, moduleId: string, payload: LogStudySessionPayload) {
    notice.value = null;
    return runAction(loggingSession, 'Não foi possível registrar a sessão de estudo.', async () => {
      const res = await post<LogStudySessionResponse>(
        `/academy/tracks/${trackId}/modules/${moduleId}/sessions`,
        payload,
      );
      state.value = res.state;
      notice.value = `Sessão de ${res.session.durationMinutes} min registrada.`;
      return res;
    });
  }

  function requestCoping(trackId: string, moduleId: string, payload: RequestCopingPayload) {
    notice.value = null;
    return runAction(loadingCoping, 'Não foi possível montar a intervenção agora.', async () => {
      const res = await post<RequestCopingResponse>(
        `/academy/tracks/${trackId}/modules/${moduleId}/coping`,
        payload,
      );
      intervention.value = res.intervention;
      if (res.fallbackReason) notice.value = res.fallbackReason;
      return res;
    });
  }

  return {
    state,
    intervention,
    loadingState,
    savingNotes,
    loggingSession,
    loadingCoping,
    notice,
    error,
    loadStudyState,
    saveQuickNotes,
    logSession,
    requestCoping,
  };
}
