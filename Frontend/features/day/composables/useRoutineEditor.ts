// Estado do editor da Rotina Invisível: um só para a sala (as engrenagens, o aviso de "sem rotina" e o celular abrem o
// mesmo painel). Cada mudança sobe `version`, para o /day reler o orçamento.
import { computed, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { getUserId } from '~/composables/utils/userId';
import {
  sortBlocks,
  toPayload,
  type RoutineBlockView,
  type RoutineForm,
  type RoutineTemplateView,
} from '~/composables/utils/routineEditor';

const open = ref(false);
const blocks = ref<RoutineBlockView[]>([]);
const templates = ref<RoutineTemplateView[]>([]);
const loading = ref(false);
const failed = ref(false);
const busy = ref(false);
const message = ref('');
const version = ref(0);

const base = () => `/routine/${getUserId()}`;

const sorted = computed(() => sortBlocks(blocks.value));

function fail(error: { message?: string } | null, fallback: string): false {
  message.value = error?.message || fallback;
  return false;
}

async function load() {
  loading.value = true;
  failed.value = false;
  const [list, tpl] = await Promise.all([useApi(base()).get(), useApi('/routine/templates').get()]);
  if (list.error || !Array.isArray(list.data)) failed.value = true;
  else blocks.value = list.data as RoutineBlockView[];
  templates.value = !tpl.error && Array.isArray(tpl.data) ? (tpl.data as RoutineTemplateView[]) : [];
  loading.value = false;
}

async function show() {
  message.value = '';
  open.value = true;
  await load();
}

function dismiss() {
  open.value = false;
  message.value = '';
}

/** Mudou algo que vale para o orçamento do dia: avisa a sala. */
const changed = () => {
  version.value += 1;
};

/** Cria (sem `id`) ou edita um bloco. Devolve false com a mensagem em `message` se não deu. */
async function save(form: RoutineForm, id?: string): Promise<boolean> {
  const checked = toPayload(form);
  if (!checked.ok) return fail({ message: checked.error }, checked.error);
  busy.value = true;
  message.value = '';
  const { data, error } = id
    ? await useApi(`${base()}/${id}`).patch(checked.payload)
    : await useApi(base()).post(checked.payload);
  busy.value = false;
  if (error || !data) return fail(error, 'Não foi possível salvar o bloco.');
  const saved = data as RoutineBlockView;
  blocks.value = id ? blocks.value.map((b) => (b.id === id ? saved : b)) : [...blocks.value, saved];
  changed();
  return true;
}

async function remove(id: string): Promise<boolean> {
  busy.value = true;
  const { error } = await useApi(`${base()}/${id}`).remove();
  busy.value = false;
  if (error) return fail(error, 'Não foi possível apagar o bloco.');
  blocks.value = blocks.value.filter((b) => b.id !== id);
  changed();
  return true;
}

/** Pula (ou volta a valer) a ocorrência do bloco que começa em `day`. */
async function setSkipped(id: string, day: string, skipped: boolean): Promise<boolean> {
  busy.value = true;
  const api = skipped
    ? useApi(`${base()}/${id}/exceptions`).post({ date: day })
    : useApi(`${base()}/${id}/exceptions/${day}`).remove();
  const { data, error } = await api;
  busy.value = false;
  if (error || !data) return fail(error, 'Não foi possível mudar este dia.');
  const saved = data as RoutineBlockView;
  blocks.value = blocks.value.map((b) => (b.id === id ? saved : b));
  changed();
  return true;
}

/** Aplica um modelo pronto. Com rotina já cadastrada, só troca se `replace` for true. */
async function applyTemplate(templateId: string, replace = false): Promise<boolean> {
  busy.value = true;
  message.value = '';
  const { data, error } = await useApi(`${base()}/template`).post({ templateId, replace });
  busy.value = false;
  if (error || !Array.isArray(data)) return fail(error, 'Não foi possível aplicar o modelo.');
  blocks.value = data as RoutineBlockView[];
  changed();
  return true;
}

export function useRoutineEditor() {
  return {
    open,
    blocks: sorted,
    templates,
    loading,
    failed,
    busy,
    message,
    version,
    show,
    dismiss,
    load,
    save,
    remove,
    setSkipped,
    applyTemplate,
  };
}
