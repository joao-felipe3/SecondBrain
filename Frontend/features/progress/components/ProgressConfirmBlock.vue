<template>
  <!-- sem sugestão, o bloco não aparece; e uma falha aqui nunca impede de encerrar o dia -->
  <section
    v-if="items.length || answered || automatic.length"
    class="confirm"
    aria-labelledby="confirm-title"
  >
    <div class="head">
      <h3 id="confirm-title">O que você fez</h3>
      <button v-if="items.length > 1" type="button" class="btn" :disabled="busy" @click="acceptAll">
        Aceitar tudo
      </button>
    </div>
    <p v-if="items.length" class="hint">
      O app percebeu este trabalho. Só entra o que você aceitar; o resto não muda nada.
    </p>
    <p v-else-if="answered" class="hint">Tudo respondido.</p>

    <ul v-if="items.length" class="list">
      <li v-for="item in items" :key="item.id" class="item">
        <div class="what">
          <strong>{{ item.task.name }}</strong>
          <span>{{ suggestionText(item, day) }}</span>
          <small>{{ confidenceText(item.confidence) }}: {{ item.reason }}</small>
        </div>
        <div v-if="editingId !== item.id" class="buttons">
          <button
            type="button"
            class="btn"
            :disabled="busy"
            :aria-label="`Aceitar: ${item.task.name}`"
            @click="accept(item)"
          >
            Aceitar
          </button>
          <button
            v-if="item.kind === 'session'"
            type="button"
            class="link"
            :disabled="busy"
            :aria-label="`Ajustar: ${item.task.name}`"
            @click="startEdit(item)"
          >
            Ajustar
          </button>
          <button
            type="button"
            class="link"
            :disabled="busy"
            :aria-label="`Descartar: ${item.task.name}`"
            @click="discard(item)"
          >
            Descartar
          </button>
        </div>
        <form v-else class="edit" @submit.prevent="acceptEdited(item)">
          <label>Das <input v-model="start" type="time" required /></label>
          <label>às <input v-model="end" type="time" required /></label>
          <label class="task">
            em
            <select v-model="taskId">
              <option v-for="task in taskOptions(item)" :key="task.id" :value="task.id">
                {{ task.name }}
              </option>
            </select>
          </label>
          <button type="submit" class="btn" :disabled="busy">Aceitar assim</button>
          <button type="button" class="link" @click="editingId = null">Cancelar</button>
        </form>
      </li>
    </ul>
    <template v-if="automatic.length">
      <p class="hint">Registrado pelas regras que você ligou:</p>
      <ul class="list" aria-label="Registrado automaticamente">
        <li v-for="item in automatic" :key="item.id" class="item is-automatic">
          <div class="what">
            <strong>{{ item.task.name }}</strong>
            <span>{{ suggestionText(item, day) }}</span>
          </div>
          <button
            type="button"
            class="link"
            :disabled="busy"
            :aria-label="`Desfazer: ${item.task.name}`"
            @click="undo(item)"
          >
            Desfazer
          </button>
        </li>
      </ul>
    </template>
    <p v-if="notice" class="hint" role="status">{{ notice }}</p>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { onLiveView } from '~/composables/live/useLiveUpdates';
import {
  confidenceText,
  editedRange,
  idsOf,
  suggestionText,
  timeOf,
  type AutomaticEntry,
  type ProgressSuggestionView,
} from '~/features/progress/utils/progressSuggestions';
import { useTaskStore } from '~/stores/task';

const props = defineProps<{ day: string }>();
const emit = defineEmits<{
  /** Algo foi aceito; `concluded` traz as tarefas que terminaram com isso. */
  (event: 'accepted', concluded: string[]): void;
}>();

const items = ref<ProgressSuggestionView[]>([]);
const automatic = ref<AutomaticEntry[]>([]);
const answered = ref(false);
const busy = ref(false);
const notice = ref('');
const editingId = ref<string | null>(null);
const start = ref('');
const end = ref('');
const taskId = ref('');

const taskStore = useTaskStore();
const openTasks = computed(() =>
  taskStore.tasks
    .filter((task: any) => !task.isConcluded && !task.shelf)
    .map((task: any) => ({ id: String(task._id ?? task.id), name: String(task.name ?? '') })),
);
const taskOptions = (item: ProgressSuggestionView) => [
  item.task,
  ...openTasks.value.filter((task) => task.id !== item.task.id),
];

async function load() {
  const day = props.day;
  const { data } = await useApi(`/progress/suggestions?day=${day}`).get();
  if (day !== props.day || !Array.isArray(data)) return;
  items.value = data as ProgressSuggestionView[];
  // depois: abrir a lista é o que faz as regras rodarem
  const done = await useApi(`/progress/automatic?day=${day}`).get();
  if (day === props.day && Array.isArray(done.data)) automatic.value = done.data as AutomaticEntry[];
}

watch(
  () => props.day,
  () => {
    items.value = [];
    automatic.value = [];
    answered.value = false;
    notice.value = '';
    editingId.value = null;
    void load();
  },
  { immediate: true },
);
onBeforeUnmount(onLiveView('progress', () => void load()));

async function run(job: () => Promise<void>) {
  if (busy.value) return;
  busy.value = true;
  notice.value = '';
  try {
    await job();
  } finally {
    busy.value = false;
  }
}

function drop(ids: string[]) {
  const gone = new Set(ids);
  items.value = items.value.filter((item) => !gone.has(item.id));
  answered.value = true;
  if (editingId.value && gone.has(editingId.value)) editingId.value = null;
}

function settle(accepted: ProgressSuggestionView[]) {
  drop(accepted.map((item) => item.id));
  emit(
    'accepted',
    accepted.filter((item) => item.kind === 'task').map((item) => item.task.id),
  );
  void taskStore.loadTasks(true);
}

const send = (item: ProgressSuggestionView, action: 'accept' | 'discard', body: object = {}) =>
  run(async () => {
    const others = idsOf(item).filter((id) => id !== item.id);
    const { error } = await useApi(`/progress/suggestions/${item.id}/${action}`).post(
      others.length ? { ...body, with: others } : body,
    );
    if (error?.status === 404) {
      // já respondida em outra aba, ou expirou
      drop([item.id]);
      return;
    }
    if (error) {
      notice.value = error.message || 'Não deu para registrar agora. Tente de novo.';
      return;
    }
    if (action === 'accept') settle([item]);
    else drop([item.id]);
  });

const accept = (item: ProgressSuggestionView) => send(item, 'accept');
const discard = (item: ProgressSuggestionView) => send(item, 'discard');

const undo = (item: AutomaticEntry) =>
  run(async () => {
    const { error } = await useApi(`/progress/suggestions/${item.id}/undo`).post({});
    // 404: já desfeito em outra aba
    if (error && error.status !== 404) {
      notice.value = 'Não deu para desfazer agora. Tente de novo.';
      return;
    }
    automatic.value = automatic.value.filter((entry) => entry.id !== item.id);
    void taskStore.loadTasks(true);
  });

function startEdit(item: ProgressSuggestionView) {
  notice.value = '';
  editingId.value = item.id;
  start.value = timeOf(item.startedAt);
  end.value = timeOf(item.endedAt);
  taskId.value = item.task.id;
}

function acceptEdited(item: ProgressSuggestionView) {
  const range = editedRange(item, start.value, end.value);
  if (range) void send(item, 'accept', { ...range, taskId: taskId.value });
}

const acceptAll = () =>
  run(async () => {
    const asked = [...items.value];
    const { data, error } = await useApi('/progress/suggestions/accept').post<{
      accepted: string[];
      failed: string[];
    }>({ ids: asked.flatMap(idsOf).slice(0, 100) });
    if (error || !data) {
      notice.value = 'Não deu para registrar agora. Tente de novo.';
      return;
    }
    const accepted = new Set(data.accepted);
    if (accepted.size) settle(asked.filter((item) => accepted.has(item.id)));
    if (!data.failed.length) return;
    await load(); // o que não coube mais sai da lista; o resto continua esperando
    notice.value =
      data.failed.length === 1
        ? '1 sugestão não pôde ser registrada: o horário ou a tarefa mudou, ou falta marcar passos do checklist.'
        : `${data.failed.length} sugestões não puderam ser registradas: o horário ou a tarefa mudou, ou falta marcar passos do checklist.`;
  });
</script>

<style scoped>
.confirm {
  margin-bottom: 14px;
  padding-top: 10px;
  border-top: 1px solid rgba(90, 55, 20, 0.3);
}
.head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.head h3 {
  margin: 0 0 4px;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.05rem;
}
.hint {
  margin: 0 0 8px;
  color: #6a4520;
  font-size: 0.9rem;
  font-style: italic;
}
.list {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0 0 8px;
  padding: 0;
  list-style: none;
}
.item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  padding: 6px 8px;
  border-left: 4px solid #5f7a3a;
  border-radius: 0 6px 6px 0;
  background: rgba(106, 69, 32, 0.08);
}
.item.is-automatic {
  border-left-color: #8a6a3a;
}
.what {
  display: flex;
  flex: 1 1 220px;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
}
.what small {
  color: #6a4520;
  font-size: 0.82rem;
}
.buttons,
.edit {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}
.edit {
  flex: 1 1 100%;
}
.edit label {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.edit .task {
  flex: 1 1 200px;
}
.edit input,
.edit select {
  min-width: 0;
  min-height: 34px;
  padding: 3px 8px;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.8);
  color: inherit;
  font: inherit;
  font-size: 0.92rem;
}
.edit select {
  flex: 1;
  width: 100%;
  appearance: auto;
}
.btn {
  min-height: 34px;
  padding: 4px 14px;
  border: 1px solid #4a2a0c;
  border-radius: 8px;
  background: linear-gradient(180deg, #d9a959, #b27a30);
  color: #2a1204;
  font: inherit;
  font-size: 0.9rem;
  font-weight: 700;
  cursor: pointer;
}
.link {
  min-height: 34px;
  border: 0;
  background: none;
  color: #6a4520;
  font: inherit;
  font-size: 0.9rem;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}
.btn:disabled,
.link:disabled {
  opacity: 0.55;
  cursor: default;
}
</style>
