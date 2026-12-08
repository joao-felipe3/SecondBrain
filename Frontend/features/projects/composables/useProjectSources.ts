// Estado da aba "Fontes": o que a web já trouxe e a conversa com os materiais. Abrir a aba não gasta IA; só buscar na
// web e perguntar gastam, e as duas ações são um clique do usuário.
import { computed, ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useSourcesApi } from '~/composables/api/useSourcesApi';

export interface WebResearch {
  kind: 'method' | 'premortem' | 'norms' | 'calibration';
  text: string;
  sources: { title: string; url: string }[];
}

export interface MaterialAnswer {
  question: string;
  answer: string;
  sources: { material: string; page: number }[];
}

export const RESEARCH_TITLES: Record<WebResearch['kind'], string> = {
  method: 'Melhor método',
  premortem: 'Motivos reais de falha',
  norms: 'Requisitos legais e logísticos',
  calibration: 'Quanto tempo outros levaram',
};

export function useProjectSources(getProjectId: () => string) {
  const api = useSourcesApi();
  const web = ref<WebResearch[]>([]);
  const answers = ref<MaterialAnswer[]>([]);
  const question = ref('');
  const searching = ref(false);
  const asking = ref(false);
  const webError = ref('');
  const askError = ref('');

  const hasMethod = computed(() => web.value.some((r) => r.kind === 'method'));
  const canAsk = computed(() => question.value.trim().length >= 3 && !asking.value);

  async function load() {
    const id = getProjectId();
    if (!id) return;
    const [research, history] = await Promise.allSettled([
      api.web<WebResearch[]>(id),
      api.questions<MaterialAnswer[]>(id),
    ]);
    if (research.status === 'fulfilled') web.value = research.value ?? [];
    else webError.value = apiErrorMessage(research.reason, 'Não foi possível ler as fontes.');
    if (history.status === 'fulfilled') answers.value = history.value ?? [];
    else askError.value = apiErrorMessage(history.reason, 'Não foi possível ler as perguntas.');
  }

  async function search() {
    const id = getProjectId();
    if (!id || searching.value) return;
    searching.value = true;
    webError.value = '';
    try {
      await api.search(id);
      web.value = (await api.web<WebResearch[]>(id)) ?? [];
    } catch (e) {
      webError.value = apiErrorMessage(e, 'Não foi possível pesquisar agora.');
    } finally {
      searching.value = false;
    }
  }

  async function ask() {
    const id = getProjectId();
    if (!id || !canAsk.value) return;
    asking.value = true;
    askError.value = '';
    try {
      const answer = await api.ask<MaterialAnswer>(id, question.value.trim());
      answers.value = [answer, ...answers.value];
      question.value = '';
    } catch (e) {
      askError.value = apiErrorMessage(e, 'Não foi possível responder agora.');
    } finally {
      asking.value = false;
    }
  }

  return {
    web,
    answers,
    question,
    searching,
    asking,
    webError,
    askError,
    hasMethod,
    canAsk,
    load,
    search,
    ask,
  };
}
