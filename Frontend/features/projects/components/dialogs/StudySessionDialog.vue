<template>
  <v-dialog :model-value="modelValue" max-width="560" scrollable @update:model-value="close">
    <v-card v-if="modelValue" class="session-card">
      <v-card-title class="session-title">⏱️ Registrar sessão</v-card-title>
      <v-card-text class="session-body">
        <p class="session-note">
          Para estudo feito fora das tarefas, como uma conversa ou um episódio de série. Concluir uma
          tarefa ou um pomodoro já registra as horas.
        </p>

        <div class="session-field">
          <label for="session-minutes">Quanto tempo? (minutos)</label>
          <div class="session-chips">
            <button
              v-for="m in QUICK_MINUTES"
              :key="m"
              type="button"
              class="session-chip"
              :class="{ 'is-selected': minutes === m }"
              :aria-pressed="minutes === m"
              @click="minutes = m"
            >
              {{ durationText(m / 60) }}
            </button>
            <input
              id="session-minutes"
              v-model.number="minutes"
              type="number"
              min="15"
              step="5"
              class="session-input session-minutes"
            />
          </div>
        </div>

        <div class="session-field">
          <label for="session-package">Em qual pacote?</label>
          <select id="session-package" v-model="packageId" class="session-input session-package">
            <option value="">Nenhum em especial (conta só no ritmo)</option>
            <option v-for="p in packages" :key="p.id" :value="p.id">{{ p.name }}</option>
          </select>
          <small>Com um pacote, as horas também contam como trabalho feito do projeto.</small>
        </div>

        <div class="session-row">
          <div class="session-field">
            <label for="session-date">Quando?</label>
            <input
              id="session-date"
              v-model="date"
              type="date"
              :max="today"
              class="session-input session-date"
            />
          </div>
          <div class="session-field is-wide">
            <label for="session-text">Anotação (opcional)</label>
            <input
              id="session-text"
              v-model="note"
              type="text"
              maxlength="200"
              placeholder="ex.: conversa de 30 min sobre viagens"
              class="session-input session-text"
            />
          </div>
        </div>

        <p v-if="message" class="session-error" role="alert">{{ message }}</p>

        <template v-if="sessions.length">
          <h5 class="session-subtitle">Últimos registros</h5>
          <ul class="session-list">
            <li v-for="s in sessions" :key="s.id" class="session-item">
              <span class="session-when">{{ formatDateBr(s.date) }}</span>
              <span class="session-what">
                <strong>{{ durationText(s.hours) }}</strong>
                {{ s.packageName || 'sem pacote' }}
                <small v-if="s.note">· {{ s.note }}</small>
              </span>
              <button
                type="button"
                class="session-remove"
                :disabled="busy"
                :aria-label="`Apagar registro de ${durationText(s.hours)} em ${formatDateBr(s.date)}`"
                @click="remove(s.id)"
              >
                ✕
              </button>
            </li>
          </ul>
        </template>
      </v-card-text>

      <v-card-actions class="session-actions">
        <v-btn variant="flat" class="guild-btn guild-btn--ink" :disabled="busy" @click="close">
          Fechar
        </v-btn>
        <v-btn
          variant="flat"
          class="guild-btn guild-btn--gold session-save"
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
import { ref, watch } from 'vue';
import { useApi } from '~/composables/api';
import { notify } from '~/composables/ui/useNotice';
import { formatDateBr } from '~/features/projects/composables/usePace';
import {
  QUICK_MINUTES,
  durationError,
  durationText,
  minutesToHours,
  todayInput,
  touchProjectData,
  type StudySession,
  type StudySessionOverview,
} from '~/features/projects/composables/useStudySession';

const props = defineProps<{
  projectId: string;
  modelValue: boolean;
}>();

const emit = defineEmits<{ 'update:modelValue': [open: boolean] }>();

const today = todayInput();
const minutes = ref(30);
const packageId = ref('');
const date = ref(today);
const note = ref('');
const busy = ref(false);
const message = ref('');
const sessions = ref<StudySession[]>([]);
const packages = ref<StudySessionOverview['packages']>([]);

const base = () => `/projects/${props.projectId}/sessions`;

function apply(data: unknown) {
  const overview = data as Partial<StudySessionOverview> | null;
  sessions.value = overview?.sessions ?? [];
  packages.value = overview?.packages ?? [];
}

async function save() {
  message.value = durationError(minutes.value);
  if (message.value) return;
  busy.value = true;
  try {
    const hours = minutesToHours(minutes.value);
    const { error } = await useApi(base()).post({
      hours,
      date: date.value || today,
      ...(packageId.value ? { packageId: packageId.value } : {}),
      ...(note.value.trim() ? { note: note.value.trim() } : {}),
    });
    if (error) {
      message.value = 'Não foi possível registrar a sessão agora.';
      return;
    }
    const name = packages.value.find((p) => p.id === packageId.value)?.name;
    notify(`Sessão registrada: ${durationText(hours)}${name ? ` em ${name}` : ''}.`, 'success');
    note.value = '';
    touchProjectData();
    close();
  } finally {
    busy.value = false;
  }
}

async function remove(entryId: string) {
  busy.value = true;
  message.value = '';
  try {
    const { data, error } = await useApi(`${base()}/${entryId}`).remove();
    if (error) {
      message.value = 'Não foi possível apagar o registro.';
      return;
    }
    apply(data);
    touchProjectData();
  } finally {
    busy.value = false;
  }
}

function close() {
  emit('update:modelValue', false);
}

watch(
  () => props.modelValue,
  async (open) => {
    if (!open) return;
    message.value = '';
    date.value = today;
    const { data, error } = await useApi(base()).get();
    if (error) message.value = 'Não foi possível carregar os pacotes e registros.';
    else apply(data);
  },
  { immediate: true },
);
</script>

<style scoped>
.session-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.session-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  color: #5a3416;
}

.session-body {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.session-note {
  margin: 0;
  font-size: 0.86rem;
  color: #6b4f3a;
}

.session-field {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  min-width: 0;
}

.session-field label {
  font-size: 0.82rem;
  font-weight: 600;
}

.session-field small {
  font-size: 0.76rem;
  color: #6b4f3a;
}

.session-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.session-field.is-wide {
  flex: 1;
  min-width: 14rem;
}

.session-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
}

.session-chip {
  padding: 0.25rem 0.7rem;
  border: 1px solid rgba(110, 70, 30, 0.45);
  border-radius: 999px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.82rem;
  cursor: pointer;
}

.session-chip.is-selected {
  border-color: hsl(24, 40%, 22%);
  background: hsl(24, 35%, 26%);
  color: hsl(38, 60%, 88%);
}

.session-input {
  padding: 0.3rem 0.5rem;
  border: 1px solid rgba(110, 70, 30, 0.4);
  border-radius: 6px;
  background: #fffaf0;
  font: inherit;
  font-size: 0.86rem;
}

.session-minutes {
  width: 6rem;
}

.session-error {
  margin: 0;
  font-size: 0.86rem;
  color: var(--guild-wax-red, #a61b2b);
}

.session-subtitle {
  margin: 0.25rem 0 0;
  font-size: 0.9rem;
}

.session-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.session-item {
  display: flex;
  align-items: baseline;
  gap: 0.6rem;
  padding: 0.3rem 0;
  border-top: 1px dashed rgba(110, 70, 30, 0.25);
  font-size: 0.84rem;
}

.session-when {
  flex: none;
  color: #6b4f3a;
}

.session-what {
  flex: 1;
  min-width: 0;
}

.session-remove {
  flex: none;
  border: 0;
  background: none;
  color: var(--guild-wax-red, #a61b2b);
  cursor: pointer;
}

.session-actions {
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
}
</style>
