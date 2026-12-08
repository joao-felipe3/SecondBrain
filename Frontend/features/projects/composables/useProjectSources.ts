// Estado da aba "Fontes": o que a web já trouxe. Abrir a aba não gasta IA; só buscar na web gasta, e é um clique.
import { computed, ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useSourcesApi } from '~/composables/api/useSourcesApi';

export interface WebResearch {
  kind: 'method' | 'premortem' | 'norms' | 'calibration' | 'curriculum';
  text: string;
  sources: { title: string; url: string }[];
}

export const RESEARCH_TITLES: Record<WebResearch['kind'], string> = {
  method: 'Melhor método',
  premortem: 'Motivos reais de falha',
  norms: 'Requisitos legais e logísticos',
  calibration: 'Quanto tempo outros levaram',
  curriculum: 'Pesquisa autônoma: trilha e guias',
};

export function useProjectSources(getProjectId: () => string) {
  const api = useSourcesApi();
  const web = ref<WebResearch[]>([]);
  const searching = ref(false);
  const webError = ref('');

  const hasMethod = computed(() => web.value.some((r) => r.kind === 'method'));

  async function load() {
    const id = getProjectId();
    if (!id) return;
    try {
      web.value = (await api.web<WebResearch[]>(id)) ?? [];
    } catch (e) {
      webError.value = apiErrorMessage(e, 'Não foi possível ler as fontes.');
    }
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

  return { web, searching, webError, hasMethod, load, search };
}
