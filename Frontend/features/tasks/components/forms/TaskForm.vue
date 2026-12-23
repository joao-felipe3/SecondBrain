<template>
  <div class="task-form" v-bind="$attrs">
    <div class="title-row">
      <h1 class="form-title text-center">{{ createOrEdit }} Task</h1>
      <button
        v-if="canEnrichWithAi"
        type="button"
        class="ai-enrich-btn"
        :disabled="enriching"
        title="Gerar descrição, critério, prazo, dificuldade, prioridade, tipo, hábito, checklist, PERT e esforço com IA"
        @click="enrichWithAi"
      >
        {{ enriching ? 'Refinando…' : '✨ IA' }}
      </button>
    </div>

    <CommonTextField v-model="task.name" label="Quest Title" :required="true" />
    <CommonDescriptionField v-model="task.description" class="grow-field mb-3" />
    <CommonTextField
      v-model="task.successCriteria"
      label="Critério de sucesso"
      class="mt-1"
      placeholder="Como saber que deu certo?"
    />
    <p v-if="enrichNotice" class="ai-notice">{{ enrichNotice }}</p>

    <div class="kind-row">
      <div class="kind-toggle" role="group" aria-label="Tipo de missão">
        <button
          type="button"
          class="kind-pill"
          :class="{ 'is-active': taskKind === 'quest' }"
          @click="taskKind = 'quest'"
        >
          ⚔️ Quest
        </button>
        <button
          type="button"
          class="kind-pill"
          :class="{ 'is-active': taskKind === 'upkeep' }"
          @click="taskKind = 'upkeep'"
        >
          🔨 Upkeep
        </button>
      </div>

      <button
        v-if="!isSeries"
        type="button"
        class="habit-toggle-pill"
        :class="{ 'is-active': isHabitLocal }"
        :aria-pressed="isHabitLocal"
        @click="toggleHabit"
      >
        <span>{{ isHabitLocal ? '🔄 Hábito ativo' : '🔄 Hábito' }}</span>
      </button>
    </div>

    <v-row v-if="taskKind === 'upkeep'" dense class="mt-2 mb-n2">
      <v-col cols="12">
        <CommonSelect v-model="taskPillar" label="Pilar da Durabilidade" :items="pillarOptions" />
      </v-col>
    </v-row>

    <v-row dense class="mt-n2">
      <v-col cols="6"><CommonSlider v-model="task.difficult" label="Difficulty" /></v-col>
      <v-col cols="6"><CommonSlider v-model="task.priority" label="Priority" /></v-col>
    </v-row>

    <v-row dense>
      <v-col cols="6"
        ><CommonDatePickerField
          label="Deadline"
          v-model="localDeadline"
          :formatted="formattedDeadline"
          :minDate="getYesterday()"
          :required="true"
      /></v-col>
      <v-col cols="6"
        ><CommonDatePickerField
          label="Notification"
          v-model="localNotification"
          :formatted="formattedNotification"
          placeholder="Selecione a data"
          :minDate="getYesterday()"
      /></v-col>
    </v-row>

    <v-row dense class="mt-n3 mb-n4">
      <v-col :cols="isHabitLocal ? 6 : 12">
        <CommonSelect v-model="task.project" label="Project" :items="projectNames" :required="true" />
      </v-col>
      <v-col v-if="isHabitLocal" cols="6">
        <CommonSelect
          v-model="task.recurringRule.frequency"
          label="Frequência"
          :items="HABIT_FREQUENCIES"
          :disabled="isSeries && task.seriesScope !== 'series'"
        />
      </v-col>
    </v-row>

    <template v-if="isHabitLocal">
      <HabitSeriesControls v-if="isSeries" :task="task" @changed="emit('close')" />
      <HabitRuleFields :task="task" :is-series="isSeries" />
    </template>

    <CommonEffortSelect class="mt-n1" v-model="task.pomodorosPlanned" />

    <TaskFormKit v-model="task.kit" :visible="isDeepQuest" />

    <TaskFormTemplates :task="task" :projects="projects" :is-create="createOrEdit === 'Create'" />
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue';
import CommonTextField from '~/components/shared/fields/TextField.vue';
import CommonDescriptionField from '~/components/shared/fields/DescriptionField.vue';
import CommonSlider from '~/components/shared/fields/Slider.vue';
import CommonDatePickerField from '~/components/shared/fields/DatePickerField.vue';
import CommonSelect from '~/components/shared/fields/Select.vue';
import CommonEffortSelect from '~/components/shared/fields/EffortSelect.vue';
import TaskFormTemplates from '~/features/tasks/components/forms/TaskFormTemplates.vue';
import HabitRuleFields from '~/features/tasks/components/forms/HabitRuleFields.vue';
import HabitSeriesControls from '~/features/tasks/components/forms/HabitSeriesControls.vue';
import TaskFormKit from '~/features/tasks/components/forms/TaskFormKit.vue';
import { useSettings } from '~/composables/useSettings';
import { useApi } from '~/composables/api/useApi';
import { HABIT_FREQUENCIES } from '~/composables/utils/habitRule';

const props = defineProps({
  task: {
    type: Object,
    required: true,
  },
  projects: {
    type: Array,
    default: () => [],
  },
  deadline: [String, Date],
  notification: [String, Date],
  createOrEdit: {
    type: String,
    default: 'Create',
  },
  isValid: Boolean,
  isHabit: {
    type: Boolean,
    default: false,
  },
});

const emit = defineEmits(['update:is-valid', 'close']);

// Derived list of project names for the select
const projectNames = computed(() => (props.projects || []).map((p) => p.name).filter(Boolean));

const localDeadline = ref(props.task.deadline);
const localNotification = ref(props.task.notification);

// Sincronização de entrada (props → local)
watch(
  () => props.deadline,
  (val) => {
    localDeadline.value = val;
  },
);
watch(
  () => props.notification,
  (val) => {
    localNotification.value = val;
  },
);

// Formatadores
const formattedDeadline = computed(() => {
  return localDeadline.value ? formatDateToDDMMYYYY(localDeadline.value) : '';
});
const formattedNotification = computed(() => {
  return localNotification.value ? formatDateToDDMMYYYY(localNotification.value) : '';
});

function getYesterday() {
  const date = new Date();
  date.setDate(date.getDate() - 1); // Subtrai um dia
  return date;
}

function formatDateToDDMMYYYY(date) {
  if (!date) return '';
  const d = new Date(date);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

const canEnrichWithAi = computed(() => Boolean(props.task?.name?.trim()));
const enriching = ref(false);
const enrichNotice = ref('');

function parseLocalIsoDate(iso) {
  if (typeof iso !== 'string') return null;
  const match = iso.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d), 12, 0, 0);
}

async function enrichWithAi() {
  if (!canEnrichWithAi.value || enriching.value) return;
  enriching.value = true;
  enrichNotice.value = '';
  try {
    const { data, error } = await useApi('/tasks/ai/draft').post({
      title: props.task.name.trim(),
      project: typeof props.task.project === 'string' ? props.task.project : undefined,
      existingDescription: props.task.description?.trim() || undefined,
    });
    if (error || !data) {
      enrichNotice.value = 'Não foi possível gerar os campos agora. Tente novamente em instantes.';
      return;
    }

    if (data.description) props.task.description = data.description;
    if (data.successCriteria) props.task.successCriteria = data.successCriteria;
    if (data.definitionOfDone) props.task.definitionOfDone = data.definitionOfDone;
    if (Number.isFinite(Number(data.difficult))) props.task.difficult = Number(data.difficult);
    if (Number.isFinite(Number(data.priority))) props.task.priority = Number(data.priority);

    if (data.kind === 'upkeep' || data.kind === 'quest') {
      taskKind.value = data.kind;
      if (data.kind === 'upkeep' && data.pillar) {
        props.task.pillar = data.pillar;
      }
    }

    if (data.isHabit) {
      microTaskTypeUi.value = 'habit';
      props.task.microTaskType = 'habit';
      props.task.recurringRule = {
        frequency: data.frequency || 'daily',
        interval: 1,
      };
    } else {
      microTaskTypeUi.value = 'None';
      props.task.microTaskType = undefined;
      props.task.recurringRule = undefined;
    }

    const parsedDeadline = parseLocalIsoDate(data.deadline);
    if (parsedDeadline) {
      localDeadline.value = parsedDeadline;
      props.task.deadline = parsedDeadline.toISOString();
    }

    if (Number.isFinite(Number(data.pertOptimisticMinutes))) {
      props.task.pertOptimisticMinutes = Number(data.pertOptimisticMinutes);
    }
    if (Number.isFinite(Number(data.pertMostLikelyMinutes))) {
      props.task.pertMostLikelyMinutes = Number(data.pertMostLikelyMinutes);
    }
    if (Number.isFinite(Number(data.pertPessimisticMinutes))) {
      props.task.pertPessimisticMinutes = Number(data.pertPessimisticMinutes);
    }
    if (Number.isFinite(Number(data.pertExpectedMinutes))) {
      props.task.pertExpectedMinutes = Number(data.pertExpectedMinutes);
    }
    if (Number.isFinite(Number(data.pomodorosPlanned))) {
      props.task.pomodorosPlanned = Number(data.pomodorosPlanned);
    }

    if (Array.isArray(data.checklist) && data.checklist.length > 0) {
      props.task.checklist = data.checklist.map((item) => ({
        item: String(item),
        completed: false,
      }));
    }

    const saveLabel = props.createOrEdit === 'Create' ? 'Create' : 'Edit';
    const pertSummary = data.pertExpectedMinutes ? ` PERT ~${data.pertExpectedMinutes}min` : '';
    enrichNotice.value =
      data.source === 'ai'
        ? `Campos preenchidos pela IA (${pertSummary.trim()}, ${props.task.pomodorosPlanned}p). Revise e clique em ${saveLabel}.`
        : `Preenchimento local aplicado (IA indisponível; ${pertSummary.trim()}, ${props.task.pomodorosPlanned}p). Revise e clique em ${saveLabel}.`;
  } finally {
    enriching.value = false;
  }
}

/** Uma ocorrência de um hábito que já existe (e não uma tarefa nova, ou comum virando hábito). */
const isSeries = computed(
  () => Boolean(props.task._id ?? props.task.id) && Boolean(props.task.parentRecurringId),
);

const microTaskTypeUi = ref(
  props.task.microTaskType === 'habit' || props.isHabit ? 'habit' : props.task.microTaskType || 'None',
);

function toggleHabit() {
  if (isHabitLocal.value) {
    microTaskTypeUi.value = 'None';
    props.task.microTaskType = undefined;
    props.task.recurringRule = undefined;
  } else {
    microTaskTypeUi.value = 'habit';
    props.task.microTaskType = 'habit';
    if (!props.task.recurringRule) {
      props.task.recurringRule = { frequency: 'daily', interval: 1 };
    } else if (!props.task.recurringRule.interval) {
      props.task.recurringRule.interval = 1;
    }
  }
}

// Quest (padrão) vs Upkeep (manutenção de pilar, sem XP nem moedas)
const pillarOptions = [
  { title: 'Sono', value: 'sleep' },
  { title: 'Alimentação', value: 'food' },
  { title: 'Ordem', value: 'order' },
];
const taskKind = computed({
  get: () => (props.task.kind === 'upkeep' ? 'upkeep' : 'quest'),
  set: (value) => {
    props.task.kind = value;
    if (value === 'upkeep' && !props.task.pillar) {
      props.task.pillar = 'order';
    } else if (value === 'quest') {
      props.task.pillar = undefined;
    }
  },
});
const taskPillar = computed({
  get: () => props.task.pillar || 'order',
  set: (value) => {
    props.task.pillar = value;
  },
});
const { effective: effectiveSettings } = useSettings();
const isDeepQuest = computed(() => {
  if (taskKind.value !== 'quest') return false;
  const minDiff = effectiveSettings.value.deepMissionMinDifficulty ?? 3;
  const minPomos = effectiveSettings.value.deepMissionMinPomodoros ?? 3;
  return (
    Number(props.task.difficult ?? 0) >= minDiff || Number(props.task.pomodorosPlanned ?? 0) >= minPomos
  );
});

// Backend requires `pomodorosPlanned` (Number). If the user hasn't selected effort yet,
// default to 1 to prevent POST /tasks 400.
if (props.task && (props.task.pomodorosPlanned === null || props.task.pomodorosPlanned === undefined)) {
  props.task.pomodorosPlanned = 1;
}

// Computed property controlado exclusivamente pelo toggle local para permitir ativar e desativar livremente
const isHabitLocal = computed(() => microTaskTypeUi.value === 'habit');

// um modelo aplicado de fora (Usar modelo) muda o tipo da tarefa: o seletor acompanha
watch(
  () => props.task.microTaskType,
  (value) => {
    const next = value || 'None';
    if (microTaskTypeUi.value !== next) microTaskTypeUi.value = next;
  },
);

watch(microTaskTypeUi, (value) => {
  props.task.microTaskType = value === 'None' ? undefined : value;

  if (value === 'habit') {
    if (!props.task.recurringRule) {
      props.task.recurringRule = { frequency: 'daily', interval: 1 };
    } else if (!props.task.recurringRule.interval) {
      props.task.recurringRule.interval = 1;
    }
  } else {
    props.task.recurringRule = undefined;
    if (props.task.checklist === undefined) {
      props.task.autoGenerateChecklist = true;
    }
  }
});

watch(localDeadline, (val) => {
  if (val && val instanceof Date && !isNaN(val)) {
    props.task.deadline = val.toISOString();
  } else {
    props.task.deadline = null;
  }
});

watch(localNotification, (val) => {
  if (val && val instanceof Date && !isNaN(val)) {
    props.task.notification = val.toISOString();
  } else {
    props.task.notification = null;
  }
});

// Inicializa regra padrão se já é hábito (editando existente)
if (isHabitLocal.value && !props.task.recurringRule) {
  props.task.recurringRule = { frequency: 'daily', interval: 1 };
}

function normalizeTaskProject() {
  const names = projectNames.value || [];
  if (!props.task) return;
  // a lista de projetos ainda não chegou (missão aberta por link): limpar agora tiraria a missão do projeto dela
  if (props.task.project && !props.projects?.length) return;
  const p = props.task.project;
  if (!p) {
    props.task.project = null;
    return;
  }

  if (typeof p === 'object') {
    if (p.name) {
      props.task.project = p.name;
      return;
    }
    const foundById = (props.projects || []).find((pr) => pr._id === p._id);
    props.task.project = foundById ? foundById.name || null : null;
    return;
  }

  if (typeof p === 'string') {
    if (names.includes(p)) return;
    // or it may be an id that we can map to a name
    const found = (props.projects || []).find((pr) => pr._id === p);
    if (found) {
      props.task.project = found.name || null;
      return;
    }
    // otherwise clear invalid value
    props.task.project = null;
  }
}

normalizeTaskProject();
watch(projectNames, () => normalizeTaskProject(), { immediate: true });
watch(
  () => props.task.project,
  () => normalizeTaskProject(),
);

const isValidDate = (dateStr) => {
  const date = new Date(dateStr);
  return !isNaN(date.getTime());
};

const isFormValid = computed(() => {
  return (
    props.task.name?.trim() !== '' && isValidDate(localDeadline.value) && props.task.pomodorosPlanned > 0
  );
});

watch(
  () => [props.task.name, props.task.pomodorosPlanned, localDeadline.value, props.task.microTaskType],
  () => {
    const valid = isFormValid.value;
    emit('update:is-valid', valid);
  },
  { immediate: true },
);
</script>

<style scoped>
.task-form {
  padding: 0.75rem 1rem 0.5rem;
}

.title-row {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 0.55rem;
}

.form-title {
  margin: 0;
  font-size: 1.95rem;
  line-height: 1.1;
  letter-spacing: 0.02em;
  color: #3a1c08;
  text-shadow: 0 1px 0 rgba(255, 244, 214, 0.75);
}

.ai-enrich-btn {
  position: absolute;
  right: 0;
  padding: 4px 10px;
  border-radius: 999px;
  border: 1.5px solid rgba(110, 50, 8, 0.45);
  background: linear-gradient(180deg, #f8e4a8 0%, #e6c16d 100%);
  color: #3a1c08;
  font-family: 'Irish Grover', cursive;
  font-size: 0.78rem;
  cursor: pointer;
  box-shadow: 0 1px 2px rgba(45, 22, 6, 0.25);
  transition:
    transform 0.12s ease,
    filter 0.12s ease;
}

.ai-enrich-btn:hover:not(:disabled) {
  filter: brightness(1.05);
  transform: translateY(-1px);
}

.ai-enrich-btn:disabled {
  opacity: 0.65;
  cursor: wait;
}

.ai-notice {
  margin: -6px 0 4px;
  font-size: 0.75rem;
  color: #5c3a1e;
  font-style: italic;
}

.habit-toggle-pill {
  flex: 1;
  padding: 6px 12px;
  border-radius: 9px;
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  background: rgba(92, 58, 30, 0.12);
  color: #4a2810;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
  white-space: nowrap;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;
}

.habit-toggle-pill:hover:not(.is-active) {
  background: rgba(92, 58, 30, 0.2);
}

.habit-toggle-pill.is-active {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  border-color: #5a2806;
  box-shadow:
    inset 0 1px 0 rgba(255, 224, 150, 0.32),
    0 1px 3px rgba(30, 12, 2, 0.35);
}

.kind-row {
  display: flex;
  flex-wrap: nowrap;
  align-items: stretch;
  gap: 8px;
  margin-bottom: 2px;
}

.kind-toggle {
  flex: 2;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 3px;
  border-radius: 9px;
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  background: rgba(92, 58, 30, 0.12);
  box-shadow: inset 0 1px 2px rgba(45, 22, 6, 0.16);
}

.kind-pill {
  flex: 1;
  padding: 6px 10px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: #4a2810;
  font-family: 'Irish Grover', cursive;
  font-size: 0.85rem;
  letter-spacing: 0.03em;
  text-align: center;
  cursor: pointer;
  transition:
    background 0.15s ease,
    color 0.15s ease,
    box-shadow 0.15s ease;
}

.kind-pill:hover:not(.is-active) {
  background: rgba(92, 58, 30, 0.12);
}

.kind-pill.is-active {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  box-shadow:
    inset 0 1px 0 rgba(255, 224, 150, 0.32),
    0 1px 3px rgba(30, 12, 2, 0.35);
}

.habit-section {
  animation: slideIn 0.2s ease-out;
  margin-top: 0.4rem;
}

@keyframes slideIn {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.habit-label {
  font-family: 'Irish Grover', cursive;
}
</style>
