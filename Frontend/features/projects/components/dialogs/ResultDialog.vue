<template>
  <v-dialog :model-value="modelValue" max-width="560" scrollable @update:model-value="close">
    <v-card v-if="modelValue" class="result-card">
      <v-card-title class="result-title">🎯 Registrar resultado</v-card-title>
      <v-card-text class="result-body">
        <p class="result-note">
          Nota de simulado, prova ou lista de exercícios. A revisão do plano usa isso para reforçar o que
          você errou e aliviar o que você já domina.
        </p>

        <div class="result-row">
          <div class="result-field">
            <label for="result-kind">Tipo</label>
            <select id="result-kind" v-model="draft.kind" class="result-input">
              <option v-for="k in RESULT_KINDS" :key="k.value" :value="k.value">{{ k.label }}</option>
            </select>
          </div>
          <div class="result-field">
            <label for="result-date">Quando?</label>
            <input id="result-date" v-model="draft.date" type="date" :max="today" class="result-input" />
          </div>
        </div>

        <div class="result-field">
          <label for="result-title">Nome</label>
          <input
            id="result-title"
            v-model="draft.title"
            type="text"
            maxlength="120"
            class="result-input"
            placeholder="Ex.: Simulado 1 de IA"
          />
        </div>

        <div class="result-field">
          <label for="result-score">Nota geral (%)</label>
          <input
            id="result-score"
            v-model.number="draft.scorePct"
            type="number"
            min="0"
            max="100"
            class="result-input result-score"
          />
        </div>

        <div class="result-field">
          <label>Por tópico (opcional): onde foi bem e onde foi mal</label>
          <div v-for="(topic, i) in draft.topics" :key="i" class="topic-row" data-testid="topic-row">
            <input
              v-model="topic.name"
              type="text"
              maxlength="120"
              class="result-input"
              placeholder="Tópico"
            />
            <input
              v-model.number="topic.scorePct"
              type="number"
              min="0"
              max="100"
              class="result-input topic-score"
              placeholder="%"
            />
            <button
              type="button"
              class="topic-remove"
              aria-label="Remover tópico"
              @click="draft.topics.splice(i, 1)"
            >
              ✕
            </button>
          </div>
          <button
            v-if="draft.topics.length < MAX_TOPICS"
            type="button"
            class="topic-add"
            data-testid="topic-add"
            @click="draft.topics.push({ name: '', scorePct: null })"
          >
            + Adicionar tópico
          </button>
        </div>

        <div class="result-field">
          <label for="result-note">Observação (opcional)</label>
          <input
            id="result-note"
            v-model="draft.note"
            type="text"
            maxlength="500"
            class="result-input"
          />
        </div>

        <p v-if="message" class="result-message" role="alert">{{ message }}</p>

        <section v-if="results.length" class="result-history">
          <h4>Resultados registrados</h4>
          <ul>
            <li v-for="r in results" :key="r._id" data-testid="result-item">
              <span>
                {{ formatDateBr(r.date) }} · {{ r.title }} · <strong>{{ r.scorePct }}%</strong>
              </span>
              <button
                type="button"
                :disabled="busy"
                :aria-label="`Apagar ${r.title}`"
                @click="remove(r._id)"
              >
                ✕
              </button>
            </li>
          </ul>
        </section>
      </v-card-text>
      <v-card-actions class="result-actions">
        <v-spacer />
        <v-btn variant="text" @click="close">Fechar</v-btn>
        <v-btn
          variant="flat"
          class="guild-btn guild-btn--gold result-save"
          :loading="busy"
          :disabled="busy"
          @click="save"
        >
          Registrar
        </v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { reactive, ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import { notify } from '~/composables/ui/useNotice';
import { formatDateBr } from '~/features/projects/composables/usePace';
import {
  MAX_TOPICS,
  RESULT_KINDS,
  resultError,
  resultPayload,
  type ProjectResultView,
  type ResultDraft,
} from '~/features/projects/composables/useProjectResults';
import { todayInput } from '~/features/projects/composables/useStudySession';

const props = defineProps<{ projectId: string; modelValue: boolean }>();
const emit = defineEmits<{ 'update:modelValue': [open: boolean] }>();

const today = todayInput();
const blank = (): ResultDraft => ({
  kind: 'simulado',
  title: '',
  scorePct: null,
  date: today,
  topics: [],
  note: '',
});
const draft = reactive<ResultDraft>(blank());
const busy = ref(false);
const message = ref('');
const results = ref<ProjectResultView[]>([]);

const base = () => `/projects/${props.projectId}/results`;

async function load() {
  const { data } = await useApi(base()).get<ProjectResultView[]>();
  results.value = Array.isArray(data) ? data : [];
}

async function save() {
  message.value = resultError(draft);
  if (message.value) return;
  busy.value = true;
  try {
    const { error } = await useApi(base()).post(resultPayload(draft));
    if (error) {
      message.value = error.serverMessage ?? 'Não foi possível registrar o resultado agora.';
      return;
    }
    notify(`Resultado registrado: ${draft.title.trim()} (${draft.scorePct}%).`, 'success');
    Object.assign(draft, blank());
    await load();
  } finally {
    busy.value = false;
  }
}

async function remove(id: string) {
  busy.value = true;
  try {
    const { error } = await useApi(`${base()}/${id}`).remove();
    if (error) message.value = 'Não foi possível apagar o resultado.';
    else results.value = results.value.filter((r) => r._id !== id);
  } finally {
    busy.value = false;
  }
}

function close() {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  (open) => {
    if (!open) return;
    message.value = '';
    load();
  },
  { immediate: true },
);
</script>

<style scoped>
.result-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}
.result-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}
.result-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.result-note {
  margin: 0;
  font-size: 0.86rem;
  color: #6b4f3a;
}
.result-row {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
}
.result-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}
.result-field label {
  font-size: 0.82rem;
  font-weight: 600;
}
.result-input {
  width: 100%;
  padding: 0.35rem 0.5rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  color: inherit;
}
.result-score {
  max-width: 8rem;
}
.topic-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  margin-bottom: 0.3rem;
}
.topic-score {
  max-width: 5.5rem;
}
.topic-remove,
.topic-add,
.result-history button {
  background: none;
  border: 0;
  cursor: pointer;
  color: #7a4b1c;
  font: inherit;
}
.topic-add {
  align-self: flex-start;
  font-size: 0.82rem;
  text-decoration: underline;
}
.result-message {
  margin: 0;
  color: #9a2a1a;
  font-size: 0.85rem;
}
.result-history h4 {
  margin: 0 0 0.3rem;
  font-size: 0.85rem;
}
.result-history ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.result-history li {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-size: 0.82rem;
  padding: 0.1rem 0;
}
</style>
