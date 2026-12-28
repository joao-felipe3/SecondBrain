// Estado do capítulo "Conversa": o histórico do projeto, a mensagem em edição e o que resta do limite do dia.
import { computed, ref } from 'vue';
import { apiErrorMessage } from '~/composables/api/http';
import { useChatApi } from '~/composables/api/useChatApi';

export interface ChatMessage {
  question: string;
  answer: string;
  web: boolean;
  basis: string[];
  sources: { material: string; page: number }[];
  /** o que a pessoa já fez ou anotou e apoiou a resposta */
  memories?: { kind: 'task' | 'dump' | 'note'; title: string; at: string }[];
  /** as tarefas e os projetos ligados que apoiaram a resposta */
  linked?: { kind: 'task' | 'project'; title: string; why: string }[];
  links: { title: string; url: string }[];
}

export const BASIS_LABELS: Record<string, string> = {
  projeto: '📜 do seu projeto',
  materiais: '📚 dos materiais',
  memoria: '🧠 da sua memória',
  ligacoes: '🔗 do que está ligado',
  geral: '💡 conhecimento geral',
  web: '🌐 da web',
};

/** De onde veio uma lembrança, para a pessoa conferir. */
export const memoryText = ({ kind, title, at }: NonNullable<ChatMessage['memories']>[number]) => {
  const day = new Date(at).toLocaleDateString('pt-BR');
  if (kind === 'task') return `Tarefa: ${title}, concluída em ${day}`;
  if (kind === 'note') return `Nota de ${day}: ${title}`;
  return `Descarga de ${day}: ${title}`;
};

export const linkedText = ({ kind, title, why }: NonNullable<ChatMessage['linked']>[number]) =>
  `${kind === 'task' ? 'Tarefa' : 'Projeto'}: ${title}${why ? ` (${why})` : ''}`;

export function useProjectChat(getProjectId: () => string) {
  const api = useChatApi();
  const messages = ref<ChatMessage[]>([]);
  const draft = ref('');
  const web = ref(false);
  /** a pergunta que está esperando resposta */
  const pending = ref('');
  const error = ref('');
  const left = ref<number | null>(null);
  const webLeft = ref<number | null>(null);
  /** a memória está ligada; `null` enquanto não se sabe */
  const memory = ref<boolean | null>(null);

  const canSend = computed(() => draft.value.trim().length >= 2 && !pending.value && left.value !== 0);

  function setLimits(data: { left?: number; webLeft?: number }) {
    left.value = data.left ?? null;
    webLeft.value = data.webLeft ?? null;
    if (webLeft.value === 0) web.value = false;
  }

  async function load() {
    const id = getProjectId();
    if (!id) return;
    try {
      const data = await api.history<{
        messages: ChatMessage[];
        left: number;
        webLeft: number;
        memory?: boolean;
      }>(id);
      messages.value = data?.messages ?? [];
      memory.value = data?.memory ?? null;
      setLimits(data ?? {});
    } catch (e) {
      error.value = apiErrorMessage(e, 'Não foi possível abrir a conversa.');
    }
  }

  async function send() {
    const id = getProjectId();
    if (!id || !canSend.value) return;
    const question = draft.value.trim();
    pending.value = question;
    draft.value = '';
    error.value = '';
    try {
      const data = await api.send<{ message: ChatMessage; left: number; webLeft: number }>(
        id,
        question,
        web.value,
      );
      messages.value = [...messages.value, data.message];
      web.value = false;
      setLimits(data);
    } catch (e) {
      draft.value = question;
      error.value = apiErrorMessage(e, 'Não foi possível responder agora.');
    } finally {
      pending.value = '';
    }
  }

  return { messages, draft, web, pending, error, left, webLeft, memory, canSend, load, send };
}
