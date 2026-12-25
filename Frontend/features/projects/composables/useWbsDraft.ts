// Rascunho da WBS: o que a IA acabou de gerar, antes de o usuário gravar. Ele confere o plano (fontes, renomear, ajustar
// horas, recusar) e resolve o estouro de orçamento; nada vai ao projeto até clicar em salvar. Quem grava é a página da WBS.
import { computed, ref } from 'vue';
import { useWbsApi } from '~/composables/api/useWbsApi';
import { apiErrorMessage } from '~/composables/api/http';
import type { MaterialsUsed } from '~/features/projects/composables/useProjectMaterials';
import type { ResearchUsed } from '~/features/projects/composables/usePlanResearch';
import {
  countLeaves,
  extractWbsNodes,
  reviewBudget,
  reviewValidation,
  sumHours,
  type WBSBudgetValidation,
  type WBSNodeUI,
  type WBSValidation,
} from '~/features/projects/composables/planningTree';

/** A resposta do servidor ao gerar a WBS (ou ao acertar o orçamento dela). */
export interface GeneratedWbs {
  nodes?: WBSNodeUI[];
  wbs?: WBSNodeUI[];
  validation?: WBSValidation | null;
  budgetValidation?: WBSBudgetValidation | null;
  materialsUsed?: MaterialsUsed | null;
  researchUsed?: ResearchUsed | null;
}

export function useWbsDraft(getProjectId: () => string | undefined) {
  /** null = não há rascunho */
  const nodes = ref<WBSNodeUI[] | null>(null);
  const validation = ref<WBSValidation | null>(null);
  const budget = ref<WBSBudgetValidation | null>(null);
  const materials = ref<MaterialsUsed | null>(null);
  const research = ref<ResearchUsed | null>(null);
  const resolving = ref(false);
  const message = ref('');

  const leafCount = computed(() => countLeaves(nodes.value ?? []));
  const totalHours = computed(() => sumHours(nodes.value ?? []));
  const blocked = computed(() => Boolean(budget.value?.overBudget));

  /** Abre o rascunho com a resposta do servidor ao gerar a WBS. */
  async function open(response: GeneratedWbs | null | undefined) {
    const id = getProjectId();
    nodes.value = extractWbsNodes(response ?? {});
    materials.value = response?.materialsUsed ?? null;
    research.value = response?.researchUsed ?? null;
    validation.value = response?.validation ?? null;
    budget.value = response?.budgetValidation ?? null;
    message.value = '';
    if (!validation.value && id) {
      try {
        validation.value = await useWbsApi().validateWbs<WBSValidation>(id, nodes.value);
      } catch {
        validation.value = null;
      }
    }
  }

  /** A árvore revisada pelo usuário: os avisos (8/80 e orçamento) acompanham o que está na tela. */
  function applyReview(next: WBSNodeUI[]) {
    nodes.value = next;
    if (validation.value) validation.value = reviewValidation(next);
    if (budget.value) budget.value = reviewBudget(next, budget.value);
  }

  /** 'normalize' ajusta os pacotes ao orçamento; 'reject' descarta o rascunho. Devolve false se a WBS foi descartada. */
  async function resolveBudget(strategy: 'normalize' | 'reject'): Promise<boolean> {
    const id = getProjectId();
    if (!id || !budget.value || !nodes.value) return true;
    resolving.value = true;
    message.value = '';
    try {
      const data = await useWbsApi().resolveBudget<GeneratedWbs | null>(id, {
        nodes: nodes.value,
        budgetHours: budget.value.budgetHours,
        strategy,
      });
      if (strategy === 'reject') {
        discard();
        return false;
      }
      if (Array.isArray(data?.nodes)) nodes.value = data.nodes;
      validation.value = data?.validation ?? validation.value;
      budget.value = data?.budgetValidation ?? budget.value;
      return true;
    } catch (error) {
      message.value = apiErrorMessage(
        error,
        'Não foi possível resolver o budget da WBS. Tente novamente.',
      );
      return true;
    } finally {
      resolving.value = false;
    }
  }

  function discard() {
    nodes.value = null;
    validation.value = null;
    budget.value = null;
    materials.value = null;
    research.value = null;
    message.value = '';
  }

  return {
    nodes,
    validation,
    budget,
    materials,
    research,
    resolving,
    message,
    leafCount,
    totalHours,
    blocked,
    open,
    applyReview,
    resolveBudget,
    discard,
  };
}
