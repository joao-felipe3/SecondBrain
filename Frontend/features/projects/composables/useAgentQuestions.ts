// As perguntas dirigidas antes de iniciar o agente: só o que falta, já com a sugestão para o usuário confirmar. O que
// ficar em branco não é enviado; sem nenhuma resposta, o agente parte do SMART salvo.
import { computed, ref } from 'vue';
import { useAgentApi } from '~/composables/api/useAgentApi';
import { apiErrorMessage } from '~/composables/api/http';

export interface AgentQuestion {
  question: string;
  suggestedAnswer: string;
  source: string | null;
}

export function useAgentQuestions(getProjectId: () => string | undefined) {
  const api = useAgentApi();
  const items = ref<(AgentQuestion & { answer: string })[]>([]);
  const asked = ref(false);
  const loading = ref(false);
  const error = ref('');

  const answers = computed(() =>
    items.value
      .filter((q) => q.answer.trim())
      .map((q) => `${q.question} ${q.answer.trim()}`.slice(0, 1000)),
  );

  async function load() {
    const id = getProjectId();
    if (!id || loading.value) return;
    loading.value = true;
    error.value = '';
    try {
      const found = (await api.questions<AgentQuestion[]>(id)) ?? [];
      items.value = found.map((q) => ({ ...q, answer: q.suggestedAnswer }));
      asked.value = true;
    } catch (e) {
      error.value = apiErrorMessage(e, 'Não foi possível preparar as perguntas.');
    } finally {
      loading.value = false;
    }
  }

  return { items, asked, loading, error, answers, load };
}
