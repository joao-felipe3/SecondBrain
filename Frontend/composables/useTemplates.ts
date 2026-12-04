// Modelos de tarefa do usuário (`/templates/:userId`): estado único para o app inteiro, como o `useSettings`.
import { computed, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { notify } from '~/composables/ui/useNotice';
import { getUserId } from '~/composables/utils/userId';

export interface TemplateFields {
  name: string;
  priority: number | null;
  difficulty: number | null;
  pomodorosPlanned: number | null;
  projectId: string | null;
  checklist: string[];
  description?: string;
  /** Só nos modelos de hábito. */
  recurringRule?: { frequency: string; interval: number; daysOfWeek?: number[] };
  target?: number;
  category?: string;
}

export interface TaskTemplate {
  _id: string;
  name: string;
  kind: 'task' | 'habit' | 'project';
  fields: TemplateFields;
}

export const MAX_TEMPLATE_NAME = 60;

const templates = ref<TaskTemplate[]>([]);
const loaded = ref(false);
let inflight: Promise<void> | null = null;

export function resetTemplatesState() {
  templates.value = [];
  loaded.value = false;
  inflight = null;
}

/** Mensagem que o servidor mandou (ou a padrão) para mostrar na tela. */
const messageOf = (error: unknown, fallback: string): string => {
  const message = (error as { data?: { message?: unknown } })?.data?.message;
  return typeof message === 'string' && message ? message : fallback;
};

export function useTemplates() {
  const { get, post, patch, remove: del } = useApiFetch();

  async function load(): Promise<void> {
    try {
      templates.value = (await get<TaskTemplate[]>(`/templates/${getUserId()}`)) ?? [];
      loaded.value = true;
    } catch (error) {
      console.error('Failed to load templates:', error);
    }
  }

  /** Busca na primeira vez; chamadas ao mesmo tempo dividem a requisição. */
  function ensureLoaded(): Promise<void> {
    if (loaded.value) return Promise.resolve();
    inflight ??= load().finally(() => {
      inflight = null;
    });
    return inflight;
  }

  /** Salva um modelo novo; devolve a mensagem de erro, ou `null` se deu certo. */
  async function save(
    name: string,
    fields: TemplateFields,
    kind: 'task' | 'habit' = 'task',
  ): Promise<string | null> {
    const trimmed = name.trim();
    if (!trimmed) return 'Dê um nome ao modelo.';
    if (trimmed.length > MAX_TEMPLATE_NAME) return `Use até ${MAX_TEMPLATE_NAME} caracteres.`;
    try {
      const created = await post<TaskTemplate>(`/templates/${getUserId()}`, {
        name: trimmed,
        kind,
        fields,
      });
      templates.value = [...templates.value, created];
      return null;
    } catch (error) {
      return messageOf(error, 'Não foi possível salvar o modelo.');
    }
  }

  async function remove(id: string): Promise<string | null> {
    try {
      await del(`/templates/${getUserId()}/${id}`);
      templates.value = templates.value.filter((t) => t._id !== id);
      return null;
    } catch (error) {
      notify('Não foi possível apagar o modelo.', 'error');
      return messageOf(error, 'Não foi possível apagar o modelo.');
    }
  }

  /** Renomeia um modelo; devolve a mensagem de erro, ou `null` se deu certo. */
  async function rename(id: string, name: string): Promise<string | null> {
    const trimmed = name.trim();
    if (!trimmed) return 'Dê um nome ao modelo.';
    if (trimmed.length > MAX_TEMPLATE_NAME) return `Use até ${MAX_TEMPLATE_NAME} caracteres.`;
    try {
      const updated = await patch<TaskTemplate>(`/templates/${getUserId()}/${id}`, { name: trimmed });
      templates.value = templates.value.map((t) =>
        t._id === id ? { ...t, name: updated?.name ?? trimmed } : t,
      );
      return null;
    } catch (error) {
      return messageOf(error, 'Não foi possível renomear o modelo.');
    }
  }

  const taskTemplates = computed(() => templates.value.filter((t) => t.kind === 'task'));
  const habitTemplates = computed(() => templates.value.filter((t) => t.kind === 'habit'));
  /** Os que dá para usar ao criar uma tarefa (tarefa e hábito), na ordem em que foram salvos. */
  const usableTemplates = computed(() =>
    templates.value.filter((t) => t.kind === 'task' || t.kind === 'habit'),
  );

  return {
    templates,
    taskTemplates,
    habitTemplates,
    usableTemplates,
    ensureLoaded,
    load,
    save,
    rename,
    remove,
  };
}
