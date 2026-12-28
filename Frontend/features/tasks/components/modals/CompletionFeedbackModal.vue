<template>
  <v-dialog
    :model-value="isOpen"
    max-width="600px"
    :persistent="saving"
    :class="{ 'loot-drop-active': showLootDrop }"
    @update:model-value="handleDialogUpdate"
  >
    <v-card class="completion-feedback-modal" elevation="12">
      <template v-if="feedback">
        <!-- Header -->
        <v-card-title class="modal-header">
          <div class="header-content">
            <span v-if="sealed" class="done-seal" data-testid="done-seal" aria-hidden="true">✓</span>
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

        <!-- mexer no painel é seguir adiante: acaba o prazo do "Desfazer", e a pergunta do esforço já pode vir -->
        <v-card-text class="modal-content" @pointerdown="goAhead" @keydown="goAhead">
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

          <!-- o comentário da IA custa crédito: só vem quando a pessoa pede -->
          <section v-if="canAskScribe" class="section scribe">
            <button
              type="button"
              class="action-btn action-btn--ghost"
              data-testid="ask-scribe-btn"
              :disabled="asking"
              @click="askScribe"
            >
              {{ asking ? 'Consultando o escriba…' : 'Pedir um comentário do escriba (IA)' }}
            </button>
            <p v-if="scribeFailed" class="scribe-note" role="status">
              O escriba não respondeu agora. O resumo acima continua valendo.
            </p>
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

        <!-- correção rápida do nível de desafio para calibrar o Flow (Fase 16, item 21) -->
        <FlowFeedbackBar
          :task-id="task?._id ? String(task._id) : null"
          :difficulty="typeof task?.difficult === 'number' ? task.difficult : null"
        />

        <!-- fora da parte que rola: a pergunta chega um instante depois e não empurra o que está sendo lido -->
        <section
          v-if="effort || effortGiven"
          class="effort-question"
          role="group"
          aria-label="Esforço da tarefa"
        >
          <p v-if="effortGiven" class="scribe-note" role="status">
            Esforço {{ effortGiven }} de 10 registrado.
          </p>
          <template v-else>
            <h3>O quanto isso drenou sua barra?</h3>
            <EffortScale @rate="rateEffort" />
            <WhyLink id="effort-question" text="Por que perguntar?" />
          </template>
        </section>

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
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useApiFetch } from '~/composables/useApiFetch';
import { commitHeld } from '~/stores/task.held';
import { useEffortPrompt } from '~/composables/useEffortPrompt';
import { useSettings } from '~/composables/useSettings';
import { useSuggestions } from '~/composables/useSuggestions';
import EffortScale from '~/features/hero/components/EffortScale.vue';
import FlowFeedbackBar from '~/features/mirror/components/FlowFeedbackBar.vue';
import type { MaybeTask, TaskLike } from '~/models/Task';

interface Props {
  isOpen: boolean;
  task?: TaskLike | null;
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
/** O comentário da IA: quem está esperando a resposta, se já veio e se falhou. */
const asking = ref(false);
let scribeRequest = 0;
const hasScribe = ref(false);
const scribeFailed = ref(false);
const canAskScribe = computed(() => !!props.task?._id && !hasScribe.value);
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

const saving = ref(false);
const error = ref('');

const api = useApiFetch();

/** O esforço desta tarefa, que antes abria outro cartão depois deste painel. */
const { isOn } = useSuggestions();
const { prompt: effortPrompt, openPanel, closePanel, answer: answerEffort } = useEffortPrompt();
const panelTask = ref<string | null>(null);
const effortGiven = ref<number | null>(null);
const effort = computed(
  () => !!panelTask.value && effortPrompt.value?.taskId === panelTask.value && isOn('effort-question'),
);
function rateEffort(value: number) {
  effortGiven.value = value;
  void answerEffort(value);
}

function computeChecklistPercent(task: MaybeTask): {
  percent: number;
  completed: number;
  total: number;
} {
  const checklist = Array.isArray(task?.checklist) ? task.checklist : [];
  if (checklist.length === 0) return { percent: 100, completed: 0, total: 0 };
  const completed = checklist.filter((item) =>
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
  const actualMinutes = Number(props.task?.pomodorosDid) > 0 ? Number(props.task?.pomodorosDid) * 25 : 0;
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
  const actualTime = Number(props.task.pomodorosDid) > 0 ? Number(props.task.pomodorosDid) * 25 : 0;
  const expectedTime = Number(props.task.pertExpectedMinutes || 0);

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

/** Abre na hora, com o resumo feito aqui mesmo. */
function openFeedback() {
  resetModal();
  const local = buildLocalFallbackFeedback();
  feedback.value = local;
  applySuggestion(local.suggestion);
  if (!props.task?._id) return;
  panelTask.value = String(props.task._id);
  openPanel(panelTask.value);
}

async function askScribe() {
  const taskId = panelTask.value;
  if (!taskId || asking.value) return;
  const request = ++scribeRequest;
  asking.value = true;
  scribeFailed.value = false;
  let comment: Feedback | null = null;
  try {
    comment = toFeedbackResponse(
      await api.fetch<unknown>(`/tasks/${taskId}/completion-feedback`, { method: 'POST', body: {} }),
    );
  } catch (err) {
    console.warn('[CompletionFeedbackModal] O comentário da IA não veio:', err);
  }
  if (request !== scribeRequest) return; // o painel fechou enquanto a resposta vinha
  asking.value = false;
  if (!comment) {
    scribeFailed.value = true;
    return;
  }
  hasScribe.value = true;
  feedback.value = comment;
  selectedSteps.value = [];
  applySuggestion(comment.suggestion);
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

function goAhead() {
  if (panelTask.value) void commitHeld(panelTask.value);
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
  scribeRequest += 1;
  asking.value = false;
  hasScribe.value = false;
  scribeFailed.value = false;
  if (panelTask.value) closePanel(panelTask.value);
  panelTask.value = null;
  effortGiven.value = null;
  impedimentsAnswer.value = '';
  selectedImpedimentIndex.value = null;
  selectedSteps.value = [];
  includeLootDrop.value = false;
  showLootDrop.value = false;
  error.value = '';
}

watch(
  () => props.isOpen,
  (newVal) => {
    if (newVal) {
      openFeedback();
    } else {
      resetModal();
    }
  },
);

onMounted(() => {
  if (props.isOpen) {
    openFeedback();
  }
});
onBeforeUnmount(resetModal);
</script>

<style scoped src="./CompletionFeedbackModal.css"></style>
