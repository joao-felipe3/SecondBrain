<template>
  <v-dialog
    :model-value="isOpen"
    max-width="600px"
    :persistent="saving"
    :class="{ 'loot-drop-active': showLootDrop }"
    @update:model-value="handleDialogUpdate"
  >
    <v-card class="completion-feedback-modal" elevation="12">
      <!-- fora dos dois estados: o selo bate uma vez só, enquanto o texto ainda carrega -->
      <span v-if="sealed" class="done-seal" data-testid="done-seal" aria-hidden="true">✓</span>
      <!-- Loading State with Skip always visible -->
      <div v-if="loading.feedback" class="loading-section">
        <v-progress-circular indeterminate color="#6e3208" size="48" />
        <p class="loading-text mt-4">Consultando o escriba...</p>
        <button
          type="button"
          class="skip-btn skip-btn--loading"
          data-testid="skip-feedback-btn"
          @click="handleClose"
        >
          Pular agora
        </button>
      </div>

      <template v-else-if="feedback">
        <!-- Header -->
        <v-card-title class="modal-header">
          <div class="header-content">
            <span v-if="sealed" class="seal-room" />
            <span v-else class="task-emoji">🎉</span>
            <div class="header-text">
              <h2>{{ feedback.celebration || 'Tarefa Concluída!' }}</h2>
              <p class="subtitle">{{ task?.name }}</p>
            </div>
            <button
              type="button"
              class="skip-btn skip-btn--header"
              data-testid="skip-feedback-btn"
              :disabled="saving"
              @click="handleClose"
            >
              Pular agora
            </button>
          </div>
        </v-card-title>

        <v-card-text class="modal-content">
          <p v-if="isLocalFallback" class="fallback-notice">
            Resumo local — escriba de IA indisponível no momento.
          </p>

          <!-- Validation Summary Section -->
          <section v-if="feedback.validation" class="section validation-summary">
            <div class="section-header">
              <span class="section-icon">✓</span>
              <h3>Validação</h3>
            </div>
            <div class="validation-content">
              <p>{{ feedback.validation }}</p>
              <div v-if="validationMetrics" class="metrics-grid">
                <div class="metric-card">
                  <span class="metric-label">Checklist</span>
                  <span class="metric-value">{{ validationMetrics.checklistPercent }}%</span>
                  <v-progress-linear
                    :model-value="validationMetrics.checklistPercent"
                    color="#7c3f09"
                    bg-color="rgba(92, 58, 30, 0.16)"
                    height="5"
                    rounded
                    class="mt-1"
                  />
                </div>
                <div class="metric-card">
                  <span class="metric-label">Tempo Executado</span>
                  <span class="metric-value">{{ validationMetrics.actualTimeFormatted }}</span>
                </div>
                <div class="metric-card">
                  <span class="metric-label">Tempo Esperado</span>
                  <span class="metric-value">{{ validationMetrics.expectedTimeFormatted }}</span>
                </div>
                <div class="metric-card">
                  <span class="metric-label">Desempenho</span>
                  <span class="metric-value" :class="validationMetrics.performanceClass">
                    {{ validationMetrics.performance }}
                  </span>
                </div>
              </div>
            </div>
          </section>

          <!-- Text Suggestion Callout -->
          <section v-if="suggestionText" class="section suggestion-callout">
            <div class="section-header">
              <span class="section-icon">🧭</span>
              <h3>Próximo Passo Sugerido</h3>
            </div>
            <p class="suggestion-callout__text">{{ suggestionText }}</p>
          </section>

          <!-- Structured Next Steps Suggestions Section -->
          <section v-if="suggestedSteps.length > 0" class="section next-steps-section">
            <div class="section-header">
              <span class="section-icon">📋</span>
              <h3>Próximos Passos</h3>
            </div>
            <div class="suggestions-container">
              <div
                v-for="(step, idx) in suggestedSteps"
                :key="idx"
                class="suggestion-pill"
                :class="{ selected: selectedSteps.includes(idx) }"
                @click="toggleStep(idx)"
              >
                <span class="pill-title">{{ step.title }}</span>
                <span class="pill-description">{{ step.description }}</span>
              </div>
            </div>
          </section>

          <!-- Impediments Question Section -->
          <section v-if="feedback.question" class="section impediments-section">
            <div class="section-header">
              <span class="section-icon">❓</span>
              <h3>Impedimentos</h3>
            </div>
            <p class="question-text">{{ feedback.question }}</p>
            <div class="impediment-options">
              <button
                v-for="(opt, i) in impedimentOptions"
                :key="opt.key"
                type="button"
                class="impediment-pill"
                :class="{ selected: selectedImpedimentIndex === i }"
                @click="selectImpediment(i)"
              >
                {{ opt.label }}
              </button>
            </div>
            <textarea
              v-model="impedimentsAnswer"
              class="impediment-textarea"
              placeholder="Escreva aqui qualquer impedimento encontrado..."
              rows="3"
            />
          </section>

          <!-- Loot Drop Option -->
          <section v-if="!showLootDrop" class="section loot-option">
            <label class="loot-checkbox">
              <input v-model="includeLootDrop" type="checkbox" />
              <span>Incluir "loot drop" de celebração</span>
            </label>
          </section>
        </v-card-text>

        <!-- Loot Drop Animation -->
        <div v-if="showLootDrop" class="loot-drop-container">
          <div v-for="i in 15" :key="i" class="loot-drop" :style="getLootDropStyle(i)" />
        </div>

        <!-- Action Buttons -->
        <v-card-actions class="modal-actions">
          <p v-if="error" class="inline-save-error">{{ error }}</p>
          <button
            type="button"
            class="action-btn action-btn--ghost"
            :disabled="saving"
            @click="handleClose"
          >
            Pular agora
          </button>
          <v-spacer />
          <button
            type="button"
            class="action-btn action-btn--primary"
            :disabled="saving"
            @click="handleConfirm"
          >
            {{ saving ? 'Salvando...' : '📜 Registrar & Concluir' }}
          </button>
        </v-card-actions>
      </template>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { useSettings } from '~/composables/useSettings';

interface Props {
  isOpen: boolean;
  task?: any;
}

interface Feedback {
  celebration: string;
  validation: string;
  question: string;
  suggestion?: string | SuggestedStep[];
}

interface SuggestedStep {
  title: string;
  description: string;
}

const props = defineProps<Props>();
const emit = defineEmits(['close', 'confirmed']);

const { effective: settings } = useSettings();
const sealed = computed(() => settings.value.microCelebrationEnabled);

const feedback = ref<Feedback | null>(null);
const suggestionText = ref('');
const suggestedSteps = ref<SuggestedStep[]>([]);
const isLocalFallback = ref(false);
const impedimentsAnswer = ref('');
const impedimentOptions = ref([
  { key: 'none', label: 'Nenhum', text: 'Nenhum impedimento', action: null },
  {
    key: 'technical',
    label: 'Técnico',
    text: 'Problema técnico durante a execução',
    action: 'raise-impediment',
  },
  {
    key: 'dependency',
    label: 'Dependência',
    text: 'Aguardando dependência externa',
    action: 'notify-dependency',
  },
  { key: 'other', label: 'Outro', text: '', action: null },
]);
const selectedImpedimentIndex = ref<number | null>(null);
const selectedSteps = ref<number[]>([]);
const includeLootDrop = ref(false);
const showLootDrop = ref(false);

const loading = ref({
  feedback: false,
});

const saving = ref(false);
const error = ref('');

const api = useApiFetch();

function computeChecklistPercent(task: any): { percent: number; completed: number; total: number } {
  const checklist = Array.isArray(task?.checklist) ? task.checklist : [];
  if (checklist.length === 0) return { percent: 100, completed: 0, total: 0 };
  const completed = checklist.filter((item: any) =>
    typeof item === 'object' && item !== null ? Boolean(item.completed) : false,
  ).length;
  return {
    percent: Math.round((completed / checklist.length) * 100),
    completed,
    total: checklist.length,
  };
}

function buildLocalFallbackFeedback(): Feedback {
  const taskName = String(props.task?.name || 'Tarefa').trim() || 'Tarefa';
  const isUpkeep = props.task?.kind === 'upkeep';
  const { percent, completed, total } = computeChecklistPercent(props.task);
  const actualMinutes =
    Number(props.task?.actualTimeSpent) ||
    (Number(props.task?.pomodorosDid) > 0 ? Number(props.task.pomodorosDid) * 25 : 0);
  const timeNote = actualMinutes > 0 ? ` Tempo dedicado: ${Math.round(actualMinutes)} min.` : '';

  return {
    celebration: isUpkeep
      ? `Manutenção "${taskName}" concluída — ordem e ritmo preservados!`
      : `Parabéns por concluir "${taskName}"!`,
    validation:
      total > 0
        ? `Checklist: ${percent}% completo (${completed}/${total} passos).${timeNote}`
        : `Checklist: 100% completo — entrega registrada.${timeNote}`,
    question: 'Houve algum impedimento durante a execução? (resuma em 1 frase)',
    suggestion:
      percent < 100
        ? 'Sugestão: revisar os pontos não concluídos e planejar o próximo passo (PDCA).'
        : isUpkeep
          ? 'Sugestão: aproveitar o ambiente em ordem para seguir seu próximo bloco com leveza.'
          : 'Sugestão: revisar o resultado entregue e planejar o próximo passo concreto (PDCA).',
  };
}

function toFeedbackResponse(payload: unknown): Feedback | null {
  if (!payload) return null;

  let rawAny: unknown = payload;
  if (typeof payload === 'object' && 'feedback' in (payload as Record<string, unknown>)) {
    rawAny = (payload as Record<string, unknown>).feedback;
  }

  if (typeof rawAny === 'string') {
    let p: unknown = rawAny;
    for (let i = 0; i < 3; i++) {
      try {
        const parsed = JSON.parse(p as string);
        if (typeof parsed === 'string') {
          p = parsed;
          continue;
        }
        return toFeedbackResponse(parsed);
      } catch {
        try {
          const unescaped = (p as string).replace(/\\"/g, '"');
          const parsed2 = JSON.parse(unescaped);
          if (typeof parsed2 === 'string') {
            p = parsed2;
            continue;
          }
          return toFeedbackResponse(parsed2);
        } catch {
          // ignore
        }
        return null;
      }
    }
    return null;
  }

  if (!rawAny || typeof rawAny !== 'object') return null;

  const raw = rawAny as Record<string, unknown>;
  const celebration = typeof raw.celebration === 'string' ? raw.celebration.trim() : '';
  const validation = typeof raw.validation === 'string' ? raw.validation.trim() : '';
  const question = typeof raw.question === 'string' ? raw.question.trim() : '';

  if (!celebration && !validation && !question) return null;

  const normalized: Feedback = { celebration, validation, question };
  if (typeof raw.suggestion === 'string') {
    normalized.suggestion = raw.suggestion.trim();
  } else if (Array.isArray(raw.suggestion)) {
    normalized.suggestion = raw.suggestion as SuggestedStep[];
  }

  return normalized;
}

function applySuggestion(suggestion: Feedback['suggestion']) {
  suggestionText.value = '';
  suggestedSteps.value = [];

  if (!suggestion) return;
  if (Array.isArray(suggestion)) {
    suggestedSteps.value = suggestion.filter((s) => s && typeof s.title === 'string');
    return;
  }

  const trimmed = suggestion.trim();
  if (!trimmed) return;
  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        suggestedSteps.value = parsed.filter((s) => s && typeof s.title === 'string');
        return;
      }
    } catch {
      // fall through to plain text suggestion
    }
  }
  suggestionText.value = trimmed;
}

const validationMetrics = computed(() => {
  if (!props.task) return null;

  const { percent: checklistPercent } = computeChecklistPercent(props.task);
  const actualTime =
    Number(props.task.actualTimeSpent) ||
    (Number(props.task.pomodorosDid) > 0 ? Number(props.task.pomodorosDid) * 25 : 0);
  const expectedTime = Number(props.task.pertExpectedMinutes || props.task.timeExpectedMinutes || 0);

  const formatMinutes = (minutes: number) => {
    if (minutes <= 0) return '—';
    if (minutes < 60) return `${Math.round(minutes)}min`;
    const hours = Math.floor(minutes / 60);
    const mins = Math.round(minutes % 60);
    return mins > 0 ? `${hours}h ${mins}min` : `${hours}h`;
  };

  let performance = 'Excelente';
  let performanceClass = 'performance-excellent';

  if (expectedTime > 0 && actualTime > 0) {
    const ratio = actualTime / expectedTime;
    if (ratio > 1.5) {
      performance = 'Acima do esperado';
      performanceClass = 'performance-slow';
    } else if (ratio > 1) {
      performance = 'Um pouco acima';
      performanceClass = 'performance-slightly-slow';
    } else if (ratio < 0.7) {
      performance = 'Muito rápido!';
      performanceClass = 'performance-fast';
    }
  }

  return {
    checklistPercent,
    actualTimeFormatted: formatMinutes(actualTime),
    expectedTimeFormatted: formatMinutes(expectedTime),
    performance,
    performanceClass,
  };
});

function handleDialogUpdate(value: boolean) {
  if (!value && !saving.value) {
    handleClose();
  }
}

function getLootDropStyle(index: number) {
  const angle = (index / 15) * Math.PI * 2;
  const distance = 100 + Math.random() * 150;
  const x = Math.cos(angle) * distance;
  const y = Math.sin(angle) * distance;
  const duration = 0.6 + Math.random() * 0.4;
  const delay = index * 0.05;

  return {
    '--x': `${x}px`,
    '--y': `${y}px`,
    '--duration': `${duration}s`,
    '--delay': `${delay}s`,
  } as Record<string, string>;
}

async function loadFeedback() {
  if (!props.task?._id) {
    const local = buildLocalFallbackFeedback();
    feedback.value = local;
    applySuggestion(local.suggestion);
    isLocalFallback.value = true;
    return;
  }

  try {
    loading.value.feedback = true;
    error.value = '';
    isLocalFallback.value = false;

    const response = await api.fetch<unknown>(`/tasks/${props.task._id}/completion-feedback`, {
      method: 'POST',
      body: {},
    });

    const normalizedFeedback = toFeedbackResponse(response);
    if (normalizedFeedback) {
      feedback.value = normalizedFeedback;
      applySuggestion(normalizedFeedback.suggestion);
    } else {
      const local = buildLocalFallbackFeedback();
      feedback.value = local;
      applySuggestion(local.suggestion);
      isLocalFallback.value = true;
    }
  } catch (err) {
    console.warn('[CompletionFeedbackModal] Using local fallback:', err);
    const local = buildLocalFallbackFeedback();
    feedback.value = local;
    applySuggestion(local.suggestion);
    isLocalFallback.value = true;
  } finally {
    loading.value.feedback = false;
  }
}

function toggleStep(index: number) {
  const idx = selectedSteps.value.indexOf(index);
  if (idx > -1) {
    selectedSteps.value.splice(idx, 1);
  } else {
    selectedSteps.value.push(index);
  }
}

function selectImpediment(index: number) {
  selectedImpedimentIndex.value = index;
  const opt = impedimentOptions.value[index];
  if (!opt) return;
  impedimentsAnswer.value = opt.text || '';
}

function handleClose() {
  resetModal();
  emit('close');
}

async function handleConfirm() {
  if (!props.task?._id) {
    handleClose();
    return;
  }

  try {
    saving.value = true;
    error.value = '';

    const feedbackPayload = {
      celebration: feedback.value?.celebration,
      validation: feedback.value?.validation,
      question: feedback.value?.question,
      impediments: impedimentsAnswer.value,
      impedimentType:
        selectedImpedimentIndex.value !== null
          ? impedimentOptions.value[selectedImpedimentIndex.value]!.key
          : 'none',
      action:
        selectedImpedimentIndex.value !== null
          ? impedimentOptions.value[selectedImpedimentIndex.value]!.action
          : null,
      selectedSteps: suggestedSteps.value.filter((_, idx) => selectedSteps.value.includes(idx)),
    };

    await api.fetch(`/tasks/${props.task._id}/completion-feedback`, {
      method: 'POST',
      body: feedbackPayload,
    });

    if (includeLootDrop.value) {
      showLootDrop.value = true;
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }

    emit('confirmed', feedbackPayload);
    resetModal();
  } catch (err) {
    error.value = 'Não foi possível salvar agora — use "Pular agora" para concluir.';
    console.error('[CompletionFeedbackModal] Error saving feedback:', err);
  } finally {
    saving.value = false;
  }
}

function resetModal() {
  feedback.value = null;
  suggestionText.value = '';
  suggestedSteps.value = [];
  isLocalFallback.value = false;
  impedimentsAnswer.value = '';
  selectedImpedimentIndex.value = null;
  selectedSteps.value = [];
  includeLootDrop.value = false;
  showLootDrop.value = false;
  error.value = '';
  loading.value.feedback = false;
}

watch(
  () => props.isOpen,
  async (newVal) => {
    if (newVal) {
      await loadFeedback();
    } else {
      resetModal();
    }
  },
);

onMounted(() => {
  if (props.isOpen) {
    void loadFeedback();
  }
});
</script>

<style scoped src="./CompletionFeedbackModal.css"></style>
