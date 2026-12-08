// Planejador com IA de um projeto: as duas fases (perguntas e objetivo SMART), as chamadas ao servidor de cada uma, os
// avisos de erro e o fechamento. A WBS é outra etapa, na página da WBS do livro (ver `useWbsDraft`). Quem desenha é `ProjectPlannerDialog.vue`.
import { computed, ref, watch } from 'vue';
import type { MaterialsUsed } from '~/features/projects/composables/useProjectMaterials';
import { plannerApi } from '~/features/projects/composables/plannerApi';
import { notify } from '~/composables/ui/useNotice';
import { usePlannerQuestions } from '~/features/projects/composables/usePlannerQuestions';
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
        setError(
          'Informe horas semanais no SMART: sem elas a WBS não pode ser gerada. Replaneje se necessário.',
        );
      }
      phase.value = 2;
    } catch (error) {
      console.error('Erro ao gerar objetivo SMART:', error);
      notify('Erro ao gerar objetivo SMART. Tente novamente.', 'error');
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

  function handleClose() {
    // Reset
    phase.value = 1;
    smartObjective.value = null;
    questionsState.reset();
    materialsStep.value = false;
    questionsMaterials.value = undefined;
    clearError();
    isOpen.value = false;
  }

  return {
    ...questionsState,
    phase,
    materialsStep,
    questionsMaterials,
    startQuestions,
    loading,
    loadingMessage,
    smartObjective,
    smartReality,
    showError,
    errorMessage,
    isOpen,
    phaseTitle,
    finishQuestions,
    saveAndClose,
    handleClose,
  };
}
