// Planejador com IA de um projeto: as três fases (perguntas, objetivo SMART e WBS), as chamadas ao servidor de cada
// uma, os avisos de erro e o fechamento. Quem desenha é `ProjectPlannerDialog.vue`.
import { computed, ref, watch } from 'vue';
import type { MaterialsUsed } from '~/features/projects/composables/useProjectMaterials';
import { usePlanResearch, type ResearchUsed } from '~/features/projects/composables/usePlanResearch';
import { plannerApi } from '~/features/projects/composables/plannerApi';
import { notify } from '~/composables/ui/useNotice';
import { usePlannerQuestions } from '~/features/projects/composables/usePlannerQuestions';
import {
  countLeaves,
  extractWbsNodes,
  isValidHours,
  reviewBudget,
  reviewValidation,
  sumHours,
  type WBSBudgetValidation,
  type WBSNodeUI,
  type WBSValidation,
} from '~/features/projects/composables/planningTree';
import {
  summarizeSmartReality,
  type SmartRealityFields,
} from '~/features/projects/composables/useSmartReality';

export interface SmartObjective extends SmartRealityFields {
  specific: string;
  measurable: string;
  achievable: string;
  relevant: string;
  temporal: string;
  weeklyHours?: number;
  summary: string;
  risks: string[];
}

export interface PlannerProps {
  modelValue: boolean;
  projectId: string;
  projectName: string;
  projectDescription: string;
  shortTermGoal?: string;
  midTermGoal?: string;
  longTermGoal?: string;
}

export interface PlannerEmits {
  (e: 'update:modelValue', value: boolean): void;
  (e: 'objective-generated', objective: SmartObjective): void;
  (e: 'wbs-generated'): void;
}

export function useProjectPlanner(props: PlannerProps, emit: PlannerEmits) {
  const phase = ref(1);
  const loading = ref(false);
  const loadingMessage = ref('');

  // Nome, descrição e objetivos: a IA usa isso mesmo se o servidor perdeu a conversa
  function projectContextText(): string {
    const lines = [`Nome: ${props.projectName}`, `Descrição: ${props.projectDescription}`];
    if (props.shortTermGoal) lines.push(`Curto prazo: ${props.shortTermGoal}`);
    if (props.midTermGoal) lines.push(`Médio prazo: ${props.midTermGoal}`);
    if (props.longTermGoal) lines.push(`Longo prazo: ${props.longTermGoal}`);
    return lines.join('\n');
  }

  // Fase 1: Perguntas
  const questionsState = usePlannerQuestions({
    getProjectId: () => props.projectId,
    getProjectContext: projectContextText,
  });

  // Fase 2: Objetivo SMART (antes era Fase 3)
  const smartObjective = ref<SmartObjective | null>(null);
  // Esforço que a meta exige × prazo (calculado no backend ao gerar o SMART)
  const smartReality = computed(() => summarizeSmartReality(smartObjective.value));

  // Fase 3: WBS
  const wbsNodes = ref<WBSNodeUI[]>([]);
  const wbsValidation = ref<WBSValidation | null>(null);
  const budgetValidation = ref<WBSBudgetValidation | null>(null);
  const resolvingBudget = ref(false);
  const showError = ref(false);
  const errorMessage = ref('');

  function setError(message: string) {
    errorMessage.value = message;
    showError.value = true;
  }

  function clearError() {
    errorMessage.value = '';
    showError.value = false;
  }

  // Ao abrir, o primeiro passo são os materiais (opcional): eles direcionam as perguntas, então as perguntas só
  // são geradas depois que o usuário segue em frente.
  const materialsStep = ref(false);
  // O que os materiais deram à IA em cada etapa (undefined: sem resposta ainda; null: respondeu sem usar)
  const questionsMaterials = ref<MaterialsUsed | null | undefined>(undefined);
  const wbsMaterials = ref<MaterialsUsed | null | undefined>(undefined);
  // Pesquisa na web do melhor método (opcional, antes da WBS) e o que a WBS recebeu dela
  const planResearch = usePlanResearch(() => props.projectId);
  const wbsResearch = ref<ResearchUsed | null | undefined>(undefined);
  watch(
    () => props.modelValue,
    (newValue) => {
      if (newValue && phase.value === 1 && questionsState.questions.value.length === 0) {
        materialsStep.value = true;
      }
    },
  );

  async function startQuestions() {
    materialsStep.value = false;
    await generateQuestions();
  }

  const isOpen = computed({
    get: () => props.modelValue,
    set: (value) => emit('update:modelValue', value),
  });

  const phaseTitle = computed(() => {
    switch (phase.value) {
      case 1:
        return materialsStep.value ? 'Materiais' : 'Refinamento (Catchball)';
      case 2:
        return 'Objetivo SMART';
      case 3:
        return 'WBS (Work Breakdown Structure)';
      default:
        return '';
    }
  });

  async function finishQuestions() {
    // Salva última resposta
    questionsState.saveCurrentAnswer();

    // Gera objetivo SMART
    await generateSmartObjective();
  }

  async function generateQuestions() {
    // Validate projectId before making any API calls
    if (
      !props.projectId ||
      String(props.projectId).trim() === 'undefined' ||
      String(props.projectId).trim() === ''
    ) {
      setError('❌ Erro: Project ID não definido. Salve o projeto antes de usar o planejador com IA.');
      return;
    }

    clearError();

    loading.value = true;
    loadingMessage.value = 'Gerando perguntas estratégicas...';

    try {
      const response = await plannerApi.post(`/projects/${props.projectId}/plan-with-ai`, {
        projectName: props.projectName,
        projectDescription: props.projectDescription,
        shortTermGoal: props.shortTermGoal,
        midTermGoal: props.midTermGoal,
        longTermGoal: props.longTermGoal,
      });

      questionsState.load(response.data.questions, response.data.conversationId);
      questionsMaterials.value = response.data.materialsUsed ?? null;
    } catch (error) {
      console.error('Erro ao gerar perguntas:', error);
      notify('Erro ao gerar perguntas. Tente novamente.', 'error');
    } finally {
      loading.value = false;
    }
  }

  async function generateSmartObjective() {
    // Validate projectId before making any API calls
    if (
      !props.projectId ||
      String(props.projectId).trim() === 'undefined' ||
      String(props.projectId).trim() === ''
    ) {
      setError('❌ Erro: Project ID não definido. Salve o projeto antes de continuar.');
      return;
    }

    clearError();

    loading.value = true;
    loadingMessage.value = 'Estimando o esforço real da meta e gerando o objetivo SMART...';

    try {
      const response = await plannerApi.post(`/projects/${props.projectId}/refine-objective`, {
        conversationId: questionsState.conversationId.value,
        answers: questionsState.answers.value,
      });

      smartObjective.value = response.data.smart;
      if (!smartObjective.value?.weeklyHours || smartObjective.value.weeklyHours <= 0) {
        setError('Informe horas semanais no SMART antes de gerar WBS. Replaneje se necessário.');
      }
      phase.value = 2;
    } catch (error) {
      console.error('Erro ao gerar objetivo SMART:', error);
      notify('Erro ao gerar objetivo SMART. Tente novamente.', 'error');
    } finally {
      loading.value = false;
    }
  }

  const totalLeafCount = computed(() => countLeaves(wbsNodes.value));
  const totalEstimatedHours = computed(() => sumHours(wbsNodes.value));

  async function generateWBS() {
    if (!smartObjective.value) return;

    if (!props.projectId || String(props.projectId).trim() === 'undefined') {
      setError('❌ Erro: Project ID não definido. Salve o projeto antes de gerar WBS.');
      return;
    }

    const weeklyHours = Number(smartObjective.value.weeklyHours);
    if (!Number.isFinite(weeklyHours) || weeklyHours <= 0) {
      setError('Defina horas semanais no SMART antes de gerar WBS.');
      return;
    }

    clearError();

    loading.value = true;
    loadingMessage.value = 'Gerando WBS a partir do objetivo SMART...';

    try {
      const response = await plannerApi.post(`/projects/${props.projectId}/generate-wbs`, {
        specific: smartObjective.value.specific,
        measurable: smartObjective.value.measurable,
        achievable: smartObjective.value.achievable,
        relevant: smartObjective.value.relevant,
        temporal: smartObjective.value.temporal,
        weeklyHours,
        ...(planResearch.useResearch.value ? { useResearch: true } : {}),
      });

      const responseData = response.data || {};
      wbsNodes.value = extractWbsNodes(responseData);
      wbsMaterials.value = responseData.materialsUsed ?? null;
      wbsResearch.value = responseData.researchUsed ?? null;
      wbsValidation.value = responseData.validation || null;
      budgetValidation.value = responseData.budgetValidation || null;
      phase.value = 3;

      // Validate
      if (!wbsValidation.value) {
        try {
          const valResponse = await plannerApi.post(`/projects/${props.projectId}/wbs/validate`, {
            nodes: wbsNodes.value,
          });
          wbsValidation.value = valResponse.data;
        } catch {
          wbsValidation.value = null;
        }
      }
    } catch (error) {
      console.error('Erro ao gerar WBS:', error);
      notify('Erro ao gerar WBS. Tente novamente.', 'error');
    } finally {
      loading.value = false;
    }
  }

  /** A árvore revisada pelo usuário: os avisos (8/80 e orçamento) acompanham o que está na tela. */
  function applyReview(nodes: WBSNodeUI[]) {
    wbsNodes.value = nodes;
    if (wbsValidation.value) wbsValidation.value = reviewValidation(nodes);
    if (budgetValidation.value) {
      budgetValidation.value = reviewBudget(nodes, budgetValidation.value);
      if (!budgetValidation.value.overBudget) clearError();
    }
  }

  async function convertAndClose() {
    if (!props.projectId || String(props.projectId).trim() === 'undefined') {
      setError('❌ Erro: Project ID não definido. Salve o projeto antes de planejar as ondas.');
      return;
    }

    if (budgetValidation.value?.overBudget) {
      setError('Resolva o estouro de budget da WBS antes de planejar as ondas.');
      return;
    }

    clearError();

    loading.value = true;
    loadingMessage.value = 'Planejando ondas a partir da WBS...';

    try {
      // Save WBS first
      await plannerApi.post(`/projects/${props.projectId}/save-wbs`, {
        nodes: wbsNodes.value,
      });
      // Rolling Wave: distribui os pacotes em ondas; as micro-tarefas são detalhadas onda a onda.
      await plannerApi.post(`/projects/${props.projectId}/generate-waves`, { waveLengthDays: 28 });

      // Emit SMART objective if generated
      if (smartObjective.value) {
        emit('objective-generated', smartObjective.value);
      }
      emit('wbs-generated');
      handleClose();
    } catch (error) {
      console.error('Erro ao planejar ondas:', error);
      notify('Erro ao planejar as ondas. Tente novamente.', 'error');
    } finally {
      loading.value = false;
    }
  }

  async function saveWBSAndClose() {
    if (!props.projectId || String(props.projectId).trim() === 'undefined') {
      setError('❌ Erro: Project ID não definido. Salve o projeto antes de salvar WBS.');
      return;
    }

    if (budgetValidation.value?.overBudget) {
      setError('Resolva o estouro de budget da WBS antes de salvar.');
      return;
    }

    clearError();

    loading.value = true;
    loadingMessage.value = 'Salvando WBS...';

    try {
      await plannerApi.post(`/projects/${props.projectId}/save-wbs`, {
        nodes: wbsNodes.value,
      });

      if (smartObjective.value) {
        emit('objective-generated', smartObjective.value);
      }
      emit('wbs-generated');
      handleClose();
    } catch (error) {
      console.error('Erro ao salvar WBS:', error);
      notify('Erro ao salvar WBS. Tente novamente.', 'error');
    } finally {
      loading.value = false;
    }
  }

  function saveAndClose() {
    if (smartObjective.value) {
      emit('objective-generated', smartObjective.value);
    }
    handleClose();
  }

  async function resolveBudget(strategy: 'normalize' | 'reject') {
    if (!props.projectId || !budgetValidation.value) return;

    resolvingBudget.value = true;
    try {
      const response = await plannerApi.post(`/projects/${props.projectId}/wbs/resolve-budget`, {
        nodes: wbsNodes.value,
        budgetHours: budgetValidation.value.budgetHours,
        strategy,
      });

      const data = response.data || {};
      if (strategy === 'reject') {
        wbsNodes.value = [];
        wbsValidation.value = null;
        budgetValidation.value = null;
        phase.value = 2;
        setError('WBS rejeitada por excesso de budget. Ajuste/replaneje o SMART e gere novamente.');
        return;
      }

      if (Array.isArray(data.nodes)) {
        wbsNodes.value = data.nodes;
      }
      wbsValidation.value = data.validation || wbsValidation.value;
      budgetValidation.value = data.budgetValidation || budgetValidation.value;

      if (!budgetValidation.value?.overBudget) {
        clearError();
      }
    } catch (error) {
      console.error('Erro ao resolver budget da WBS:', error);
      setError('Não foi possível resolver o budget da WBS. Tente novamente.');
    } finally {
      resolvingBudget.value = false;
    }
  }

  function handleClose() {
    // Reset
    phase.value = 1;
    smartObjective.value = null;
    wbsNodes.value = [];
    wbsValidation.value = null;
    questionsState.reset();
    budgetValidation.value = null;
    resolvingBudget.value = false;
    materialsStep.value = false;
    questionsMaterials.value = undefined;
    wbsMaterials.value = undefined;
    wbsResearch.value = undefined;
    planResearch.resetResearch();
    clearError();
    isOpen.value = false;
  }

  return {
    ...questionsState,
    phase,
    materialsStep,
    questionsMaterials,
    wbsMaterials,
    wbsResearch,
    ...planResearch,
    startQuestions,
    loading,
    loadingMessage,
    smartObjective,
    smartReality,
    wbsNodes,
    applyReview,
    wbsValidation,
    budgetValidation,
    resolvingBudget,
    showError,
    errorMessage,
    isOpen,
    phaseTitle,
    totalLeafCount,
    totalEstimatedHours,
    isValidHours,
    finishQuestions,
    generateWBS,
    convertAndClose,
    saveWBSAndClose,
    saveAndClose,
    resolveBudget,
    handleClose,
  };
}
