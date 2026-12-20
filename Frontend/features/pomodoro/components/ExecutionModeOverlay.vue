<template>
  <div v-if="open" class="exec-overlay" role="dialog" aria-label="Modo Execução Guiado">
    <div class="exec-card">
      <header class="exec-head">
        <div class="exec-head-left">
          <h3>
            {{ phase === 'debrief' ? 'Debrief da Sessão' : `Modo Execução Guiado — Passo ${step} de 2` }}
          </h3>
          <div v-if="phase === 'setup'" class="exec-steps-ind" aria-hidden="true">
            <span :class="{ 'is-current': step === 1 }">① Missão</span>
            <span>·</span>
            <span :class="{ 'is-current': step === 2 }">② Preparo</span>
          </div>
        </div>
        <button type="button" class="exec-close" aria-label="Fechar" @click="emit('close')">✕</button>
      </header>

      <!-- Setup Passo 1: Escolher 1 tarefa -->
      <section v-if="phase === 'setup' && step === 1" class="exec-body">
        <p class="exec-hint">Escolha apenas <strong>1 missão</strong> para este ciclo de execução.</p>
        <div class="exec-list">
          <button
            v-for="t in openTasks"
            :key="taskIdOf(t)"
            type="button"
            class="exec-task-btn"
            :class="{ 'is-selected': selectedTaskId === taskIdOf(t) }"
            @click="selectTask(t)"
          >
            <span>{{ t.name }}</span>
            <span class="exec-task-meta">
              <span v-if="t.pomodorosPlanned">🍅 {{ t.pomodorosPlanned }}</span>
              <small>{{ t.status === 'doing' ? 'Em andamento' : 'Aberta' }}</small>
            </span>
          </button>
        </div>
        <div class="exec-actions">
          <button
            type="button"
            class="exec-btn exec-btn--primary"
            :disabled="!selectedTask"
            @click="step = 2"
          >
            Continuar
          </button>
        </div>
      </section>

      <!-- Setup Passo 2: 1 pergunta única + chips + foco visual opcional -->
      <section v-else-if="phase === 'setup'" class="exec-body">
        <p class="exec-task-title">{{ selectedTask?.name }}</p>
        <div class="exec-mode-row">
          <button
            type="button"
            class="exec-pill"
            :class="{ 'is-active': mode === 'focus' }"
            @click="mode = 'focus'"
          >
            Foco ({{ focusMinutes }} min)
          </button>
          <button
            type="button"
            class="exec-pill"
            :class="{ 'is-active': mode === 'maker' }"
            @click="mode = 'maker'"
          >
            Bloco Maker (60 min)
          </button>
        </div>

        <label class="exec-field">
          <span class="exec-field-head">
            <span>Meta observável deste bloco</span>
            <span class="exec-badge" :class="{ 'is-required': requiresCriteria }">
              {{ requiresCriteria ? 'Obrigatório' : 'Opcional' }}
            </span>
          </span>
          <p class="exec-subhint">Como saber que esta sessão valeu a pena?</p>
          <input
            v-model="successCriteria"
            type="text"
            maxlength="200"
            :placeholder="
              criteriaSuggestions[0]
                ? `Sugestão: ${criteriaSuggestions[0]} (Tab para usar)`
                : 'Ex.: concluir etapa principal'
            "
            @input="errorMsg = ''"
            @keydown.tab="onTabAcceptSuggestion"
          />
        </label>

        <div
          v-if="criteriaSuggestions.length"
          class="exec-chips-wrap"
          aria-label="Sugestões em 1 clique"
        >
          <span class="exec-chips-label">Sugestões rápidas (clique para selecionar):</span>
          <div class="exec-chips">
            <button
              v-for="chip in criteriaSuggestions"
              :key="chip"
              type="button"
              class="exec-chip"
              :class="{ 'is-selected': successCriteria.trim() === chip }"
              :aria-pressed="successCriteria.trim() === chip"
              @click="applySuggestion(chip)"
            >
              {{ successCriteria.trim() === chip ? '✓ ' : '+ ' }}{{ chip }}
            </button>
          </div>
        </div>

        <button
          v-if="!showVisualFocus"
          type="button"
          class="exec-vfe-toggle"
          @click="showVisualFocus = true"
        >
          {{
            visualFocusCompleted
              ? '✓ Foco visual concluído (repetir 45s)'
              : '👁️ Aquecer foco visual e respiração (45s — opcional)'
          }}
        </button>
        <VisualFocusExercise
          v-else
          @done="
            showVisualFocus = false;
            visualFocusCompleted = true;
          "
          @skip="showVisualFocus = false"
        />

        <p v-if="errorMsg" class="exec-error" role="alert">{{ errorMsg }}</p>

        <div class="exec-actions">
          <button type="button" class="exec-btn" @click="step = 1">Voltar</button>
          <button type="button" class="exec-btn exec-btn--primary" @click="launchExecution">
            Iniciar no Modo Foco
          </button>
        </div>
      </section>

      <!-- Debrief final -->
      <section v-else class="exec-body">
        <label class="exec-field">
          <span class="exec-field-head"><span>O que avançou?</span></span>
          <input v-model="debriefProgress" type="text" maxlength="280" placeholder="Resumo do avanço" />
        </label>
        <label class="exec-field">
          <span class="exec-field-head"><span>Impedimento (se houver)</span></span>
          <input v-model="debriefBlocker" type="text" maxlength="280" placeholder="Opcional" />
        </label>
        <p v-if="intrusions.length" class="exec-hint">
          Intrusões capturadas: {{ intrusions.length }} (enviadas para a Caixa de Descarga).
        </p>
        <div class="exec-actions">
          <button type="button" class="exec-btn exec-btn--primary" @click="finishDebrief">
            Finalizar
          </button>
        </div>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Task } from '~/models/Task';
import VisualFocusExercise from './VisualFocusExercise.vue';

const props = withDefaults(
  defineProps<{
    open: boolean;
    phase?: 'setup' | 'debrief';
    tasks: Task[];
    initialTaskId?: string | null;
    focusMinutes?: number;
    deepMissionMinDifficulty?: number;
    deepMissionMinPomodoros?: number;
    intrusions?: string[];
    validateStart?: (
      kind: 'focus' | 'maker',
      taskId: string,
      successCriteria?: string,
    ) => Promise<{ allowed: boolean; error?: string }>;
  }>(),
  {
    phase: 'setup',
    initialTaskId: null,
    focusMinutes: 25,
    deepMissionMinDifficulty: 3,
    deepMissionMinPomodoros: 3,
    intrusions: () => [],
    validateStart: undefined,
  },
);

const emit = defineEmits<{
  close: [];
  start: [
    payload: { taskId: string; mode: 'focus' | 'maker'; intention: string; successCriteria: string },
  ];
  debrief: [payload: { progress: string; blocker: string }];
}>();

const step = ref<1 | 2>(1);
const selectedTaskId = ref<string | null>(props.initialTaskId);
const mode = ref<'focus' | 'maker'>('focus');
const successCriteria = ref('');
const showVisualFocus = ref(false);
const visualFocusCompleted = ref(false);
const errorMsg = ref('');
const debriefProgress = ref('');
const debriefBlocker = ref('');

const taskIdOf = (t: Task) => String((t as unknown as { _id?: string; id?: string })._id ?? t.id ?? '');

const openTasks = computed(() =>
  [...(props.tasks || [])]
    .filter((t) => !t.isConcluded && t.status !== 'done')
    .sort((a, b) => (a.status === 'doing' ? -1 : b.status === 'doing' ? 1 : 0)),
);

const selectedTask = computed(
  () => openTasks.value.find((t) => taskIdOf(t) === selectedTaskId.value) ?? null,
);

const requiresCriteria = computed(() => {
  const t = selectedTask.value;
  if (!t || mode.value !== 'maker') return false;
  const isQuest = (t.kind ?? 'quest') === 'quest';
  return (
    isQuest &&
    (Number(t.difficult ?? 1) >= props.deepMissionMinDifficulty ||
      Number(t.pomodorosPlanned ?? 0) >= props.deepMissionMinPomodoros)
  );
});

const criteriaSuggestions = computed(() => {
  const t = selectedTask.value;
  if (!t) return [];
  const out: string[] = [];
  if (typeof t.definitionOfDone === 'string' && t.definitionOfDone.trim()) {
    out.push(t.definitionOfDone.trim().slice(0, 120));
  }
  const pending = (Array.isArray(t.checklist) ? t.checklist : [])
    .map((entry) =>
      typeof entry === 'string'
        ? { text: entry.trim(), done: false }
        : { text: String(entry?.item ?? '').trim(), done: Boolean(entry?.completed) },
    )
    .filter((entry) => !entry.done && entry.text);
  if (pending.length >= 2) {
    out.push(`Concluir os ${pending.length} passos pendentes do checklist`);
  }
  for (const item of pending.slice(0, 2)) {
    const short = item.text.length > 52 ? `${item.text.slice(0, 50)}…` : item.text;
    out.push(`Fazer: ${short}`);
  }
  if (out.length < 3 && typeof t.name === 'string' && t.name.trim()) {
    const shortName = t.name.trim().slice(0, 36);
    out.push(`Concluir "${shortName}" e validar resultado`);
  }
  if (out.length < 3) out.push('Concluir etapa principal sem pendências');
  if (out.length < 3) out.push('Destravar a parte crítica e registrar próximo passo');
  return [...new Set(out)].slice(0, 4);
});

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    step.value = props.initialTaskId ? 2 : 1;
    selectedTaskId.value =
      props.initialTaskId ?? (openTasks.value[0] ? taskIdOf(openTasks.value[0]) : null);
    successCriteria.value = selectedTask.value?.successCriteria ?? '';
    errorMsg.value = '';
    showVisualFocus.value = false;
    visualFocusCompleted.value = false;
  },
  { immediate: true },
);

function selectTask(task: Task) {
  selectedTaskId.value = taskIdOf(task);
  successCriteria.value = task.successCriteria ?? '';
  errorMsg.value = '';
}

function applySuggestion(chip: string) {
  successCriteria.value = chip;
  errorMsg.value = '';
}

function onTabAcceptSuggestion(e: KeyboardEvent) {
  if (!successCriteria.value.trim() && criteriaSuggestions.value[0]) {
    e.preventDefault();
    applySuggestion(criteriaSuggestions.value[0]);
  }
}

async function launchExecution() {
  if (!selectedTask.value) return;
  const criteria = successCriteria.value.trim();
  if (requiresCriteria.value && !criteria) {
    errorMsg.value = 'Informe um critério observável de concluído para iniciar o Bloco Maker.';
    return;
  }
  if (props.validateStart) {
    const check = await props.validateStart(mode.value, taskIdOf(selectedTask.value), criteria);
    if (!check.allowed) {
      errorMsg.value = check.error || 'Não foi possível iniciar a sessão.';
      return;
    }
  }
  errorMsg.value = '';
  emit('start', {
    taskId: taskIdOf(selectedTask.value),
    mode: mode.value,
    intention: criteria,
    successCriteria: criteria,
  });
  emit('close');
}

function finishDebrief() {
  emit('debrief', { progress: debriefProgress.value.trim(), blocker: debriefBlocker.value.trim() });
  debriefProgress.value = '';
  debriefBlocker.value = '';
  emit('close');
}
</script>

<style scoped src="./ExecutionModeOverlay.css"></style>
