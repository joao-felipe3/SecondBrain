import { computed, ref, type Ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useApiFetch } from '~/composables/useApiFetch';
import type {
  AddStudyModulePayload,
  AddStudyResourcePayload,
  AskTutorResponse,
  CurateModuleResponse,
  DeepResearchStatus,
  GenerateSummaryResponse,
  PlanStudyTrackResponse,
  PrerequisiteStatus,
  StudySummaryDepth,
  StudyTrack,
  StudyTrackPayload,
  TutorMessage,
  UpdateStudyModulePayload,
} from '../academy.types';

export function useAcademy() {
  const { get, post, patch, remove } = useApiFetch();

  const tracks = ref<StudyTrack[]>([]);
  const activeTrackId = ref<string | null>(null);
  const loading = ref(false);
  const saving = ref(false);
  const planning = ref(false);
  const curating = ref(false);
  const researching = ref(false);
  const summarizing = ref(false);
  const chatLoading = ref(false);
  const chatSending = ref(false);
  const error = ref<string | null>(null);
  const planNotice = ref<string | null>(null);
  const curationGuide = ref<string | null>(null);
  const summaryNotice = ref<string | null>(null);
  const deepResearchStatus = ref<DeepResearchStatus | null>(null);
  const messages = ref<TutorMessage[]>([]);

  const activeTrack = computed(
    () => tracks.value.find((track) => track.id === activeTrackId.value) ?? tracks.value[0] ?? null,
  );

  function upsert(track: StudyTrack): StudyTrack {
    const index = tracks.value.findIndex((item) => item.id === track.id);
    if (index >= 0) tracks.value.splice(index, 1, track);
    else tracks.value.unshift(track);
    activeTrackId.value = track.id;
    return track;
  }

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

  async function loadTracks() {
    await runAction(loading, 'Não foi possível carregar suas trilhas.', async () => {
      const list = await get<StudyTrack[]>('/academy/tracks');
      tracks.value = Array.isArray(list) ? list : [];
      if (tracks.value.length && !tracks.value.some((t) => t.id === activeTrackId.value)) {
        activeTrackId.value = tracks.value[0]!.id;
      }
    });
  }

  async function refreshTrack(id: string): Promise<StudyTrack | null> {
    error.value = null;
    try {
      return upsert(await get<StudyTrack>(`/academy/tracks/${id}`));
    } catch (err) {
      error.value = apiErrorMessage(err, 'Não foi possível atualizar a trilha.');
      return null;
    }
  }

  async function loadDeepResearchStatus() {
    try {
      deepResearchStatus.value = await get<DeepResearchStatus>('/academy/deep-research/status');
    } catch {
      // status opcional — a interface mostra indisponibilidade limpa
    }
  }

  function createTrack(payload: StudyTrackPayload, autoPlan = true): Promise<StudyTrack | null> {
    planNotice.value = null;
    return runAction(saving, 'Não foi possível criar a trilha.', async () => {
      const created = upsert(await post<StudyTrack>('/academy/tracks', payload));
      if (!autoPlan) return created;
      return (await generatePlan(created.id, false)) ?? created;
    });
  }

  function updateTrack(id: string, payload: Partial<StudyTrackPayload>) {
    return runAction(saving, 'Não foi possível salvar a trilha.', async () =>
      upsert(await patch<StudyTrack>(`/academy/tracks/${id}`, payload)),
    );
  }

  async function deleteTrack(id: string): Promise<boolean> {
    const res = await runAction(saving, 'Não foi possível excluir a trilha.', async () => {
      await remove(`/academy/tracks/${id}`);
      tracks.value = tracks.value.filter((item) => item.id !== id);
      if (activeTrackId.value === id) {
        activeTrackId.value = tracks.value[0]?.id ?? null;
        messages.value = [];
      }
      return true;
    });
    return Boolean(res);
  }

  function generatePlan(id: string, preserveCompleted = true) {
    planNotice.value = null;
    return runAction(planning, 'Não foi possível gerar o roadmap.', async () => {
      const res = await post<PlanStudyTrackResponse>(`/academy/tracks/${id}/plan`, {
        preserveCompleted,
      });
      upsert(res.track);
      planNotice.value = res.usedAi
        ? 'Pré-requisitos e roadmap atualizados pelo tutor de IA.'
        : (res.fallbackReason ?? 'Roadmap gerado pelo planejador local editável.');
      return res.track;
    });
  }

  function addModule(id: string, payload: AddStudyModulePayload) {
    return runAction(saving, 'Não foi possível adicionar o módulo.', async () =>
      upsert(await post<StudyTrack>(`/academy/tracks/${id}/modules`, payload)),
    );
  }

  function updateModule(id: string, moduleId: string, payload: UpdateStudyModulePayload) {
    return runAction(saving, 'Não foi possível atualizar o módulo.', async () =>
      upsert(await patch<StudyTrack>(`/academy/tracks/${id}/modules/${moduleId}`, payload)),
    );
  }

  function removeModule(id: string, moduleId: string) {
    return runAction(saving, 'Não foi possível remover o módulo.', async () =>
      upsert(await remove<StudyTrack>(`/academy/tracks/${id}/modules/${moduleId}`)),
    );
  }

  function reorderModules(id: string, moduleIds: string[]) {
    return runAction(saving, 'Não foi possível reordenar os módulos.', async () =>
      upsert(await patch<StudyTrack>(`/academy/tracks/${id}/modules/reorder`, { moduleIds })),
    );
  }

  function updatePrerequisite(id: string, prerequisiteId: string, status: PrerequisiteStatus) {
    return runAction(saving, 'Não foi possível atualizar o pré-requisito.', async () =>
      upsert(
        await patch<StudyTrack>(`/academy/tracks/${id}/prerequisites/${prerequisiteId}`, {
          status,
        }),
      ),
    );
  }

  function curateModule(id: string, moduleId: string) {
    curationGuide.value = null;
    return runAction(curating, 'Não foi possível curar links agora.', async () => {
      const res = await post<CurateModuleResponse>(`/academy/tracks/${id}/modules/${moduleId}/curate`);
      upsert(res.track);
      curationGuide.value = res.guideNote;
      return res;
    });
  }

  function addResource(id: string, moduleId: string, payload: AddStudyResourcePayload) {
    return runAction(saving, 'Não foi possível adicionar o link.', async () =>
      upsert(await post<StudyTrack>(`/academy/tracks/${id}/modules/${moduleId}/resources`, payload)),
    );
  }

  function removeResource(id: string, moduleId: string, resourceId: string) {
    return runAction(saving, 'Não foi possível remover o link.', async () =>
      upsert(
        await remove<StudyTrack>(`/academy/tracks/${id}/modules/${moduleId}/resources/${resourceId}`),
      ),
    );
  }

  function startDeepResearch(id: string) {
    return runAction(researching, 'Não foi possível iniciar a Pesquisa Profunda.', async () => {
      const updated = upsert(await post<StudyTrack>(`/academy/tracks/${id}/deep-research`));
      void loadDeepResearchStatus();
      return updated;
    });
  }

  function resumeDeepResearch(id: string) {
    return runAction(researching, 'Não foi possível retomar a Pesquisa Profunda.', async () =>
      upsert(await post<StudyTrack>(`/academy/tracks/${id}/deep-research/resume`)),
    );
  }

  function generateSummary(id: string, moduleId: string, depth: StudySummaryDepth) {
    summaryNotice.value = null;
    return runAction(summarizing, 'Não foi possível gerar o resumo.', async () => {
      const res = await post<GenerateSummaryResponse>(
        `/academy/tracks/${id}/modules/${moduleId}/summary`,
        { depth },
      );
      upsert(res.track);
      summaryNotice.value = res.usedAi
        ? 'Resumo e analogia gerados pelo tutor.'
        : (res.fallbackReason ?? 'Resumo gerado pelo modo local.');
      return res;
    });
  }

  async function loadMessages(id: string): Promise<void> {
    chatLoading.value = true;
    try {
      const list = await get<TutorMessage[]>(`/academy/tracks/${id}/chat`);
      messages.value = Array.isArray(list) ? list : [];
    } catch {
      messages.value = [];
    } finally {
      chatLoading.value = false;
    }
  }

  function askTutor(
    id: string,
    payload: { question: string; moduleId?: string | null; useWeb?: boolean },
  ) {
    return runAction(chatSending, 'Não foi possível enviar sua pergunta.', async () => {
      const res = await post<AskTutorResponse>(`/academy/tracks/${id}/chat`, payload);
      messages.value = [...messages.value, res.userMessage, res.tutorMessage];
      return res;
    });
  }

  async function clearMessages(id: string): Promise<void> {
    await runAction(saving, 'Não foi possível limpar a conversa.', async () => {
      await remove(`/academy/tracks/${id}/chat`);
      messages.value = [];
    });
  }

  return {
    tracks,
    activeTrackId,
    activeTrack,
    loading,
    saving,
    planning,
    curating,
    researching,
    summarizing,
    chatLoading,
    chatSending,
    error,
    planNotice,
    curationGuide,
    summaryNotice,
    deepResearchStatus,
    messages,
    loadTracks,
    refreshTrack,
    loadDeepResearchStatus,
    createTrack,
    updateTrack,
    deleteTrack,
    generatePlan,
    addModule,
    updateModule,
    removeModule,
    reorderModules,
    updatePrerequisite,
    curateModule,
    addResource,
    removeResource,
    startDeepResearch,
    resumeDeepResearch,
    generateSummary,
    loadMessages,
    askTutor,
    clearMessages,
  };
}
