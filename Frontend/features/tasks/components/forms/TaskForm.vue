<template>
  <div class="task-form" v-bind="$attrs">
    <div class="title-row">
      <h1 class="form-title text-center">
        {{ createOrEdit === 'Create' ? 'Novo contrato' : 'Editar contrato' }}
      </h1>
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

    <CommonTextField v-model="name" label="Título" :required="true" />
    <CommonDescriptionField v-model="description" class="grow-field mb-3" />
    <div ref="criteria">
      <CommonTextField
        v-model="successCriteria"
        label="Critério de sucesso"
        class="mt-1"
        placeholder="Como saber que deu certo?"
      />
    </div>
    <VagueTaskNotice
      v-if="createOrEdit === 'Create'"
      :task="task"
      @write="criteria?.querySelector('input')?.focus()"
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
          ⚔️ Missão
        </button>
        <button
          type="button"
          class="kind-pill"
          :class="{ 'is-active': taskKind === 'upkeep' }"
          @click="taskKind = 'upkeep'"
        >
          🔨 Manutenção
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
      <v-col cols="6"><CommonSlider v-model="difficult" label="Dificuldade" /></v-col>
      <v-col cols="6"><CommonSlider v-model="priority" label="Prioridade" /></v-col>
    </v-row>

    <v-row dense>
      <v-col cols="6"
        ><CommonDatePickerField
          :label="startsGoal ? 'Começa em' : 'Prazo'"
          v-model="localDeadline"
          :formatted="formattedDeadline"
          :minDate="getYesterday()"
          :required="isHabitLocal"
      /></v-col>
      <v-col cols="6">
        <CommonSelect v-model="project" label="Projeto" :items="projectNames" :required="true" />
      </v-col>
    </v-row>

    <v-row dense class="mt-n3 mb-n4">
      <v-col cols="6">
        <CommonSelect v-model="workType" label="Tipo de trabalho" :items="workTypeOptions" />
      </v-col>
      <v-col v-if="isHabitLocal" cols="6">
        <CommonSelect
          v-model="frequency"
          label="Frequência"
          :items="HABIT_FREQUENCIES"
          :disabled="isSeries && task.seriesScope !== 'series'"
        />
      </v-col>
      <v-col v-else cols="6">
        <CommonSelect v-model="repeatMode" label="Repetição" :items="REPEAT_OPTIONS" />
      </v-col>
    </v-row>

    <template v-if="isHabitLocal">
      <HabitSeriesControls v-if="isSeries" :task="task" @changed="emit('close')" />
      <HabitRuleFields :task="task" :is-series="isSeries" />
      <!-- a área é do hábito, não de um dia dele -->
      <CommonSelect
        v-if="!isSeries || task.seriesScope === 'series'"
        v-model="areaId"
        label="Área da vida"
        :items="areaOptions"
      />
    </template>

    <RepeatDays v-else-if="repeatMode === 'after-done'" v-model="repeatDays" class="mb-2" />

    <TaskReminderField v-if="!isHabitLocal" :task="task" class="mb-2" @close="emit('close')" />

    <CommonEffortSelect class="mt-n1" v-model="pomodorosPlanned" />

    <TaskFormKit v-model="kit" :visible="isDeepQuest" />

    <TaskFormTemplates :task="task" :projects="projects" :is-create="createOrEdit === 'Create'" />
  </div>
</template>

<script setup>
import { ref } from 'vue';
import CommonTextField from '~/components/shared/fields/TextField.vue';
import CommonDescriptionField from '~/components/shared/fields/DescriptionField.vue';
import CommonSlider from '~/components/shared/fields/Slider.vue';
import CommonDatePickerField from '~/components/shared/fields/DatePickerField.vue';
import CommonSelect from '~/components/shared/fields/Select.vue';
import CommonEffortSelect from '~/components/shared/fields/EffortSelect.vue';
import TaskFormTemplates from '~/features/tasks/components/forms/TaskFormTemplates.vue';
import HabitRuleFields from '~/features/tasks/components/forms/HabitRuleFields.vue';
import RepeatDays from '~/features/tasks/components/forms/RepeatDays.vue';
import TaskReminderField from '~/features/tasks/components/forms/TaskReminderField.vue';
import HabitSeriesControls from '~/features/tasks/components/forms/HabitSeriesControls.vue';
import VagueTaskNotice from '~/features/mirror/components/VagueTaskNotice.vue';
import TaskFormKit from '~/features/tasks/components/forms/TaskFormKit.vue';
import { useTaskForm } from '~/features/tasks/composables/useTaskForm';
import { HABIT_FREQUENCIES } from '~/composables/utils/habitRule';
import { REPEAT_OPTIONS } from '~/composables/utils/repeat';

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
const criteria = ref(null);

const {
  name,
  description,
  successCriteria,
  difficult,
  priority,
  project,
  pomodorosPlanned,
  kit,
  frequency,
  projectNames,
  localDeadline,
  formattedDeadline,
  getYesterday,
  canEnrichWithAi,
  enriching,
  enrichNotice,
  enrichWithAi,
  isSeries,
  isHabitLocal,
  startsGoal,
  toggleHabit,
  repeatMode,
  repeatDays,
  pillarOptions,
  taskKind,
  taskPillar,
  workType,
  workTypeOptions,
  areaId,
  areaOptions,
  isDeepQuest,
} = useTaskForm(props, {
  isHabit: props.isHabit,
  onValid: (valid) => emit('update:is-valid', valid),
  saveLabel: () => (props.createOrEdit === 'Create' ? 'Criar' : 'Salvar'),
});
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
