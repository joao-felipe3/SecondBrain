// Pesquisa na web do melhor método, antes de gerar a WBS (rota /projects/:id/plan-research). O texto fica guardado no
// servidor por 30 dias; aqui só se pede, se mostra e se decide se entra na geração.
import { ref } from 'vue';
import { plannerApi } from '~/features/projects/composables/plannerApi';

export interface PlanResearchView {
  method: string;
  sources: { title: string; url: string }[];
  /** true: reaproveitou a pesquisa dos últimos 30 dias, sem nova busca */
  cached: boolean;
}

/** O que a WBS recebeu da pesquisa (resposta de generate-wbs): null quando não entrou. */
export interface ResearchUsed {
  sources: { title: string; url: string }[];
}

/** Só links http(s) viram link na tela; qualquer outro esquema (javascript:, data:) é descartado. */
export function webLinks<T extends { title: string; url: string }>(sources: T[] | undefined): T[] {
  return (sources ?? []).filter((s) => /^https?:\/\//i.test(s?.url ?? ''));
}

/** O texto do SMART que serve de objetivo à pesquisa. */
export function researchObjective(smart: { specific?: string; measurable?: string; summary?: string }) {
  return [smart.specific, smart.measurable, smart.summary]
    .map((part) => (part ?? '').trim())
    .filter(Boolean)
    .join(' ')
    .slice(0, 1500);
}

/** O que se pesquisa: o melhor método (padrão) ou os motivos reais de falha (pré-mortem). */
export type PlanResearchKind = 'method' | 'premortem';

export function usePlanResearch(projectId: () => string | undefined, kind: PlanResearchKind = 'method') {
  const research = ref<PlanResearchView | null>(null);
  const researching = ref(false);
  const researchError = ref('');
  /** Se a pesquisa entra na geração da WBS (liga sozinho depois de pesquisar) */
  const useResearch = ref(false);

  async function runResearch(objective: string) {
    const id = projectId();
    if (!id || researching.value) return;
    researching.value = true;
    researchError.value = '';
    try {
      const { data } = await plannerApi.post<PlanResearchView>(`/projects/${id}/plan-research`, {
        objective,
        ...(kind === 'method' ? {} : { kind }),
      });
      research.value = data;
      useResearch.value = true;
    } catch (error) {
      researchError.value =
        (error as { serverMessage?: string })?.serverMessage ??
        'Não foi possível pesquisar o método agora. Você pode gerar a WBS sem a pesquisa.';
    } finally {
      researching.value = false;
    }
  }

  function resetResearch() {
    research.value = null;
    researching.value = false;
    researchError.value = '';
    useResearch.value = false;
  }

  return { research, researching, researchError, useResearch, runResearch, resetResearch };
}
