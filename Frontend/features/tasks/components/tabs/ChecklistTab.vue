<template>
  <div class="checklist-tab">
    <div v-if="task" class="checklist-container">
      <!-- Progress Bar -->
      <div class="checklist-header">
        <div class="checklist-title-row">
          <h1 class="checklist-title text-center py-1">✓ Checklist</h1>
          <button
            v-if="taskId"
            type="button"
            class="ai-gen-btn"
            :disabled="generatingAi"
            @click="generateChecklistWithAi"
          >
            {{ generatingAi ? 'Gerando…' : '✨ Gerar com IA' }}
          </button>
        </div>
        <div class="progress-wrapper">
          <v-progress-linear
            :model-value="completionPercentage"
            height="10"
            rounded
            :color="progressColor"
            bg-color="#d8be90"
            class="progress-bar"
          />
          <span class="progress-text">{{ completionPercentage }}%</span>
        </div>
      </div>

      <!-- AI Preview -->
      <div v-if="aiPreview.length > 0" class="ai-preview-box">
        <div class="ai-preview-title">Sugestões da IA</div>
        <ul class="ai-preview-list">
          <li v-for="(suggestion, sIdx) in aiPreview" :key="`ai-${sIdx}`">{{ suggestion }}</li>
        </ul>
        <div class="ai-preview-actions">
          <button type="button" class="ai-action-primary" @click="applyAiPreview">
            Adicionar {{ aiPreview.length }} item(ns)
          </button>
          <button type="button" class="ai-action-ghost" @click="aiPreview = []">Descartar</button>
        </div>
      </div>
      <p v-if="aiError" class="ai-error-text">{{ aiError }}</p>

      <!-- Checklist Items -->
      <div v-if="checklistItems.length > 0" class="checklist-items">
        <v-row
          v-for="(item, idx) in checklistItems"
          :key="`checklist-${idx}`"
          dense
          align="center"
          class="checklist-row"
        >
          <v-col cols="auto" class="pr-0">
            <v-checkbox
              :model-value="isItemCompleted(item)"
              @update:model-value="(val) => setChecklistItemCompleted(Number(idx), Boolean(val))"
              density="comfortable"
              hide-details
            />
          </v-col>
          <v-col>
            <div class="custom-input">
              <v-text-field
                :model-value="getItemText(item)"
                variant="solo-filled"
                density="comfortable"
                hide-details
                :class="{ 'item-completed': isItemCompleted(item) }"
                @update:model-value="(val) => setChecklistItemText(Number(idx), String(val ?? ''))"
                @blur="persistChecklist"
              />
            </div>
            <div v-if="isItemCompleted(item)" class="item-timestamp">
              {{ completionText(item) }}
            </div>
          </v-col>
        </v-row>
      </div>

      <div v-else class="empty-state">
        <p>Nenhum checklist para esta tarefa</p>
      </div>

      <!-- Quick add with Enter -->
      <div class="quick-add-row">
        <input
          v-model="newItemText"
          type="text"
          class="quick-add-input"
          placeholder="Adicionar passo e pressionar Enter…"
          @keydown.enter.prevent="submitNewChecklistItem"
        />
        <button type="button" class="ai-action-primary" @click="submitNewChecklistItem">
          + Adicionar
        </button>
      </div>
    </div>
    <div v-else class="empty-state">
      <p>Nenhum checklist para esta tarefa</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useTaskStore } from '~/stores/task';
import { useApi } from '~/composables/api/useApi';
import { useGuildAudio } from '~/composables/audio/useGuildAudio';
import { useTaskDraft } from '~/features/tasks/composables/useTaskDraft';
import { notify } from '~/composables/ui/useNotice';
import type { ChecklistItem, TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

interface Props {
  task?: TaskLike | null;
  projects?: Project[];
}

const props = withDefaults(defineProps<Props>(), {
  task: null,
  projects: () => [],
});

const { edit } = useTaskDraft(() => props.task);
const taskStore = useTaskStore();
const newItemText = ref('');
const generatingAi = ref(false);
const aiPreview = ref<string[]>([]);
const aiError = ref('');

const taskId = computed(() => props.task?._id ?? props.task?.id);

const checklistItems = computed(() => {
  return Array.isArray(props.task?.checklist) ? props.task.checklist : [];
});

// Helpers
const getItemText = (item: string | (ChecklistItem & { description?: string })): string => {
  if (typeof item === 'string') {
    return item;
  }
  return item?.item || item?.description || 'Sem título';
};

const isItemCompleted = (item: string | (ChecklistItem & { description?: string })): boolean => {
  if (typeof item === 'string') {
    return false;
  }
  return item?.completed || false;
};

/** "Completo em 25/12/2026 14:30"; sem a hora guardada, só "Completo". */
const completionText = (item: string | (ChecklistItem & { description?: string })): string => {
  if (typeof item === 'string' || !item?.completedAt) {
    return 'Completo';
  }
  const date = new Date(item.completedAt);
  const time = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `Completo em ${date.toLocaleDateString('pt-BR')} ${time}`;
};

// Computed
const completionPercentage = computed(() => {
  if (checklistItems.value.length === 0) return 0;
  const completed = checklistItems.value.filter(isItemCompleted).length;
  return Math.round((completed / checklistItems.value.length) * 100);
});

const progressColor = computed(() => {
  const pct = completionPercentage.value;
  if (pct === 100) return 'success';
  if (pct >= 75) return 'info';
  if (pct >= 50) return 'warning';
  return 'error';
});

const { playQuillScratchSound } = useGuildAudio();

/** troca um passo por outro no rascunho */
const replaceItem = (index: number, item: unknown) =>
  edit({ checklist: checklistItems.value.map((old: unknown, i: number) => (i === index ? item : old)) });
const addItems = (texts: string[]) =>
  edit({
    checklist: [...checklistItems.value, ...texts.map((item) => ({ item, completed: false }))],
  });

// Methods
const setChecklistItemCompleted = async (idx: number | string, completed: boolean) => {
  const id = taskId.value;
  if (!id) return;
  if (!Array.isArray(props.task?.checklist)) return;

  const index = Number(idx);
  if (!Number.isFinite(index)) return;

  const item = props.task.checklist[index];
  if (item == null) return;
  /** o passo aparece marcado na hora; se o servidor recusar, volta a ser como era */
  const settle = (saved: unknown) => {
    if (saved) {
      if (completed) playQuillScratchSound();
      return;
    }
    replaceItem(index, item);
    notify('Não foi possível marcar o passo. Tente de novo.', 'error');
  };
  const { completedAt: _before, ...step } =
    typeof item === 'string' ? ({ item } as ChecklistItem) : item;
  replaceItem(index, {
    ...step,
    completed,
    ...(completed ? { completedAt: new Date().toISOString() } : {}),
  });
  if (typeof item === 'string') {
    // Persist the whole checklist when legacy string items exist (backend expects objects)
    settle(await taskStore.updateMicroTaskChecklistFull(id, props.task.checklist));
    return;
  }

  // API call - atualiza item específico do checklist
  settle(await taskStore.updateMicroTaskChecklistItem(id, index, completed));
};

const toggleChecklistItem = async (idx: number | string) => {
  const index = Number(idx);
  if (!Number.isFinite(index)) return;

  const current = checklistItems.value[index];
  if (current == null) return;
  await setChecklistItemCompleted(index, !isItemCompleted(current));
};

const persistChecklist = async () => {
  const id = taskId.value;
  // tarefa ainda não criada: o checklist vai junto quando ela for salva
  if (!id || !Array.isArray(props.task?.checklist)) return;
  if (!(await taskStore.updateTask(id, { checklist: props.task.checklist }))) {
    notify('Não foi possível salvar o checklist. Os passos continuam na folha.', 'error');
  }
};

const setChecklistItemText = (idx: number, text: string) => {
  const item = props.task?.checklist?.[idx];
  if (item == null) return;
  replaceItem(
    idx,
    typeof item === 'string' ? { item: text, completed: false } : { ...item, item: text },
  );
};

const submitNewChecklistItem = async () => {
  const clean = newItemText.value.trim();
  if (!props.task) return;
  addItems([clean || 'Novo item']);
  newItemText.value = '';
  await persistChecklist();
};

const generateChecklistWithAi = async () => {
  const id = taskId.value;
  if (!id || generatingAi.value) return;
  generatingAi.value = true;
  aiError.value = '';
  try {
    const { data, error } = await useApi(`/tasks/${id}/ai/checklist`).post<{ items?: unknown[] }>({
      mode: 'append',
      apply: false,
    });
    if (error || !data) {
      aiError.value = 'Não foi possível gerar sugestões agora.';
      return;
    }
    const existing = new Set(
      checklistItems.value.map((entry) => getItemText(entry).trim().toLowerCase()),
    );
    const fresh = (Array.isArray(data.items) ? data.items : [])
      .map((item: unknown) => String(item ?? '').trim())
      .filter((item: string) => item && !existing.has(item.toLowerCase()));
    if (fresh.length === 0) {
      aiError.value = 'Todos os itens sugeridos já estão no checklist.';
      return;
    }
    aiPreview.value = fresh;
  } finally {
    generatingAi.value = false;
  }
};

const applyAiPreview = async () => {
  if (!props.task || aiPreview.value.length === 0) return;
  addItems(aiPreview.value);
  aiPreview.value = [];
  await persistChecklist();
};
</script>

<style scoped>
.checklist-tab {
  width: 100%;
  height: 100%;
  font-family: 'Irish Grover', cursive;
  color: #3e2723;
  display: flex;
  flex-direction: column;
  overflow-y: auto;
  overflow-x: hidden;
}

.checklist-container {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  padding: 0;
  margin: 0;
}

.checklist-header {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.checklist-title-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
}

.checklist-title {
  margin: 0;
  font-size: 1.95rem;
  line-height: 1.1;
  letter-spacing: 0.02em;
  color: #3a1c08;
  text-shadow: 0 1px 0 rgba(255, 244, 214, 0.75);
}

.ai-gen-btn {
  position: absolute;
  right: 0;
  padding: 5px 11px;
  border-radius: 999px;
  border: 1.5px solid rgba(110, 50, 8, 0.45);
  background: linear-gradient(180deg, #f8e4a8 0%, #e6c16d 100%);
  color: #3a1c08;
  font-family: 'Irish Grover', cursive;
  font-size: 0.78rem;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(45, 22, 6, 0.25);
}

.ai-gen-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.ai-preview-box {
  background: rgba(250, 236, 198, 0.75);
  border: 1.5px dashed #8b5a2b;
  border-radius: 10px;
  padding: 0.65rem 0.85rem;
}

.ai-preview-title {
  font-size: 0.85rem;
  color: #4a2810;
  margin-bottom: 0.35rem;
}

.ai-preview-list {
  margin: 0 0 0.55rem 1.1rem;
  padding: 0;
  font-size: 0.82rem;
  color: #3e2723;
}

.ai-preview-actions {
  display: flex;
  gap: 0.5rem;
}

.ai-action-primary {
  padding: 5px 12px;
  border-radius: 7px;
  border: 1px solid #5a2806;
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  font-family: 'Irish Grover', cursive;
  font-size: 0.8rem;
  cursor: pointer;
  white-space: nowrap;
}

.ai-action-ghost {
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid rgba(92, 58, 30, 0.38);
  background: transparent;
  color: #4a2810;
  font-family: 'Irish Grover', cursive;
  font-size: 0.8rem;
  cursor: pointer;
}

.ai-error-text {
  margin: -0.75rem 0 0;
  font-size: 0.78rem;
  color: #7f2414;
  font-style: italic;
}

.quick-add-row {
  display: flex;
  gap: 0.5rem;
  align-items: center;
}

.quick-add-input {
  flex: 1;
  padding: 7px 11px;
  border-radius: 8px;
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  background: rgba(255, 248, 226, 0.72);
  color: #3e2723;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
  outline: none;
}

.quick-add-input:focus {
  border-color: #8b5a2b;
}

/* Progress Bar */
.progress-wrapper {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.progress-bar {
  flex: 1;
}

.progress-text {
  font-size: 12px;
  color: #a6794a;
  min-width: 40px;
  text-align: right;
}

/* Checklist Items */
.checklist-items {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0;
}

.checklist-row {
  margin: 0;
}

.item-completed :deep(input) {
  text-decoration: line-through;
  opacity: 0.8;
}

.item-timestamp {
  font-size: 11px;
  opacity: 0.75;
  margin-top: 2px;
}

.empty-state {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 100%;
  font-style: italic;
  color: #a6794a;
  font-size: 14px;
}

/* Custom scrollbar */
.checklist-tab::-webkit-scrollbar {
  width: 6px;
}

.checklist-tab::-webkit-scrollbar-track {
  background: transparent;
}

.checklist-tab::-webkit-scrollbar-thumb {
  background-color: #d4a574;
  border-radius: 3px;
}

.checklist-tab::-webkit-scrollbar-thumb:hover {
  background-color: #b8934a;
}
</style>
