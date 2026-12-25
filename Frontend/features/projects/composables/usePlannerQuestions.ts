// Fase 1 do planejador com IA (Catchball): as perguntas, as respostas de cada uma, a pergunta atual e a sugestão
// de resposta da IA. Quem desenha é `ProjectPlannerDialog.vue`; as chamadas ao servidor ficam em `useProjectPlanner`.
import { ref, watch } from 'vue';
import { plannerApi } from '~/features/projects/composables/plannerApi';
import { useAnswerSuggestion } from '~/features/projects/composables/useAnswerSuggestion';

export interface PlannerQuestionsOptions {
  getProjectId: () => string;
  /** nome, descrição e objetivos do projeto: a IA usa isso mesmo se o servidor perdeu a conversa */
  getProjectContext: () => string;
}

export function usePlannerQuestions({ getProjectId, getProjectContext }: PlannerQuestionsOptions) {
  const questions = ref<string[]>([]);
  const answers = ref<string[]>([]);
  const conversationId = ref('');
  const currentQuestionIndex = ref(0);
  const currentAnswer = ref('');
  const answerEdited = ref(false);
  // Sugestão da IA: só quando o usuário pede (não há chamada automática)
  const aiFilled = ref(false);
  const pendingSuggestion = ref('');
  const {
    suggesting,
    errorMessage: suggestionError,
    requestSuggestion,
    clearError: clearSuggestionError,
  } = useAnswerSuggestion((url, body) => plannerApi.post<{ suggestedAnswer?: unknown }>(url, body));

  // Ao mudar de pergunta, restaura a resposta salva e limpa o estado da sugestão
  watch(currentQuestionIndex, (newIndex) => {
    if (newIndex >= 0 && newIndex < questions.value.length) {
      currentAnswer.value = answers.value[newIndex] || '';
      answerEdited.value = !!answers.value[newIndex];
      aiFilled.value = false;
      pendingSuggestion.value = '';
      clearSuggestionError();
    }
  });

  /** Recebe as perguntas do servidor e recomeça pela primeira, com as respostas vazias. */
  function load(newQuestions: string[], newConversationId: string) {
    questions.value = newQuestions;
    conversationId.value = newConversationId;
    answers.value = new Array(questions.value.length).fill('');
    currentQuestionIndex.value = 0;
  }

  function saveCurrentAnswer() {
    answers.value[currentQuestionIndex.value] = currentAnswer.value;
  }

  async function nextQuestion() {
    // Salva resposta atual
    saveCurrentAnswer();

    // Avança para próxima pergunta
    if (currentQuestionIndex.value < questions.value.length - 1) {
      currentQuestionIndex.value++;
    }
  }

  async function previousQuestion() {
    // Salva resposta atual
    saveCurrentAnswer();

    // Volta para pergunta anterior
    if (currentQuestionIndex.value > 0) {
      currentQuestionIndex.value--;
    }
  }

  function onAnswerInput() {
    answerEdited.value = true;
  }

  /**
   * Pede uma sugestão de resposta à IA para a pergunta atual.
   * Resposta vazia: a sugestão entra direto no campo (editável).
   * Já há texto: a sugestão aparece à parte e o usuário escolhe se substitui.
   */
  async function suggestWithAi() {
    const index = currentQuestionIndex.value;
    pendingSuggestion.value = '';

    const text = await requestSuggestion({
      projectId: getProjectId(),
      conversationId: conversationId.value,
      questionIndex: index,
      question: questions.value[index]!,
      previousAnswers: answers.value.filter((_, i) => i < index),
      projectContext: getProjectContext(),
    });

    // O usuário pode ter trocado de pergunta enquanto a IA respondia
    if (!text || index !== currentQuestionIndex.value) return;

    if (!currentAnswer.value.trim()) {
      currentAnswer.value = text;
      aiFilled.value = true;
      answerEdited.value = false;
    } else {
      pendingSuggestion.value = text;
    }
  }

  function usePendingSuggestion() {
    currentAnswer.value = pendingSuggestion.value;
    pendingSuggestion.value = '';
    aiFilled.value = true;
    answerEdited.value = false;
  }

  /** Volta ao estado de antes de abrir o diálogo. */
  function reset() {
    questions.value = [];
    answers.value = [];
    conversationId.value = '';
    currentQuestionIndex.value = 0;
    currentAnswer.value = '';
    answerEdited.value = false;
    aiFilled.value = false;
    pendingSuggestion.value = '';
    clearSuggestionError();
  }

  return {
    questions,
    answers,
    conversationId,
    currentQuestionIndex,
    currentAnswer,
    answerEdited,
    aiFilled,
    pendingSuggestion,
    suggesting,
    suggestionError,
    clearSuggestionError,
    load,
    saveCurrentAnswer,
    nextQuestion,
    previousQuestion,
    onAnswerInput,
    suggestWithAi,
    usePendingSuggestion,
    reset,
  };
}
