<!--
  O contrato em tela cheia, no celular: campos rebaixados no pergaminho com estética próxima à folha de desktop
  (tipo segmentado com ícones, dificuldade/prioridade 1–4 visíveis, projeto e tipo de trabalho em pares).
-->
<template>
  <form class="phone-form" @submit.prevent>
    <div v-if="rewardPreview" class="reward-banner" aria-label="Recompensa estimada">
      <svg class="reward-icon" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 1.5 9.8 5.4l4.2.5-3.1 2.9.8 4.2L8 11l-3.7 2 .8-4.2L2 5.9l4.2-.5Z"
          fill="#e6a930"
          stroke="#6c410a"
          stroke-width="0.9"
          stroke-linejoin="round"
        />
      </svg>
      <span>+{{ rewardPreview.xp }} XP</span>
      <span class="reward-sep" aria-hidden="true">·</span>
      <svg class="reward-icon" viewBox="0 0 16 16" aria-hidden="true">
        <circle cx="8" cy="8" r="5.8" fill="#f0c14b" stroke="#75490b" stroke-width="1" />
        <circle cx="8" cy="8" r="3.4" fill="none" stroke="#fff3c4" stroke-width="0.8" />
      </svg>
      <span>+{{ rewardPreview.coins }} moedas</span>
    </div>

    <div class="folio-field">
      <div class="label-row">
        <label class="folio-label" for="contract-name">Título *</label>
        <button
          v-if="canEnrichWithAi"
          type="button"
          class="ai-btn"
          :disabled="enriching"
          title="Preencher os outros campos com IA, a partir do título"
          @click="enrichWithAi"
        >
          {{ enriching ? 'Preenchendo…' : '✨ Preencher com IA' }}
        </button>
      </div>
      <textarea
        id="contract-name"
        v-model="name"
        class="folio-input is-title"
        rows="2"
        enterkeyhint="done"
        placeholder="Qual é o contrato?"
        @keydown.enter.prevent="($event.target as HTMLElement).blur()"
      ></textarea>
      <p v-if="enrichNotice" class="form-note" role="status">{{ enrichNotice }}</p>
    </div>

    <div class="folio-field">
      <label class="folio-label" for="contract-description">Descrição</label>
      <textarea
        id="contract-description"
        v-model="description"
        class="folio-input"
        rows="2"
        placeholder="Detalhes ou contexto rápido"
      ></textarea>
    </div>

    <div class="folio-field">
      <label class="folio-label" for="contract-criteria">Critério de sucesso</label>
      <input
        id="contract-criteria"
        ref="criteria"
        v-model="successCriteria"
        class="folio-input"
        type="text"
        placeholder="Como saber que deu certo?"
      />
    </div>
    <VagueTaskNotice v-if="create" :task="task" @write="criteria?.focus()" />

    <div class="folio-divider" aria-hidden="true">
      <span class="divider-line" />
      <PhoneHallFiligree kind="section-scroll" class="divider-scroll" />
      <span class="divider-line is-flip" />
    </div>

    <div class="kind-segmented" role="group" aria-label="Tipo de missão">
      <button
        type="button"
        class="kind-seg-btn"
        :aria-pressed="taskKind === 'quest' && !isHabitLocal"
        @click="chooseQuestKind('quest')"
      >
        <svg class="kind-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M4.5 15.5 15.5 4.5M15.5 15.5 4.5 4.5M3.5 12.2l4.3 4.3M12.2 16.5l4.3-4.3"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
          />
        </svg>
        Missão
      </button>
      <button
        type="button"
        class="kind-seg-btn"
        :aria-pressed="taskKind === 'upkeep' && !isHabitLocal"
        @click="chooseQuestKind('upkeep')"
      >
        <svg class="kind-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M4 16 12.5 7.5M10 5l5 5M11.5 3.5l5 5-2 2-5-5Z"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        Manutenção
      </button>
      <button
        v-if="!isSeries"
        type="button"
        class="kind-seg-btn"
        :aria-pressed="isHabitLocal"
        @click="toggleHabit"
      >
        <svg class="kind-icon" viewBox="0 0 20 20" aria-hidden="true">
          <path
            d="M15.5 10a5.5 5.5 0 1 1-1.6-3.9M14.5 3.5v3.2h-3.2"
            fill="none"
            stroke="currentColor"
            stroke-width="1.7"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        Hábito
      </button>
    </div>

    <div v-if="taskKind === 'upkeep'" class="folio-field">
      <label class="folio-label" for="contract-pillar">Cuida de</label>
      <select id="contract-pillar" v-model="taskPillar" class="folio-input">
        <option v-for="option in pillarOptions" :key="option.value" :value="option.value">
          {{ option.title }}
        </option>
      </select>
    </div>

    <template v-if="isHabitLocal && task.recurringRule">
      <div class="folio-field">
        <label class="folio-label" for="contract-frequency">Repete</label>
        <select
          id="contract-frequency"
          v-model="frequency"
          class="folio-input"
          :disabled="isSeries && task.seriesScope !== 'series'"
        >
          <option v-for="option in HABIT_FREQUENCIES" :key="option.value" :value="option.value">
            {{ option.title }}
          </option>
        </select>
      </div>
      <HabitSeriesControls v-if="isSeries" :task="task" @changed="emit('close')" />
      <HabitRuleFields :task="task" :is-series="isSeries" />
    </template>

    <div class="field-pair">
      <div v-for="level in LEVELS" :key="level.field" class="folio-field">
        <span class="folio-label">{{ level.label }}</span>
        <div class="level-row" role="group" :aria-label="level.aria">
          <button
            v-for="n in 4"
            :key="n"
            type="button"
            class="level-node"
            :data-level="n"
            :aria-pressed="Number(task[level.field]) === n"
            @click="edit({ [level.field]: n })"
          >
            {{ n }}
          </button>
        </div>
      </div>
    </div>

    <div class="folio-divider" aria-hidden="true">
      <span class="divider-line" />
      <PhoneHallFiligree kind="section-scroll" class="divider-scroll" />
      <span class="divider-line is-flip" />
    </div>

    <div class="field-pair">
      <div class="folio-field">
        <div class="label-row is-tight">
          <label class="folio-label" for="contract-deadline">{{
            startsGoal ? 'Começa em' : 'Prazo'
          }}</label>
          <button
            v-if="localDeadline && !isHabitLocal"
            type="button"
            class="form-note-btn"
            aria-label="Deixar sem prazo"
            @click="localDeadline = null"
          >
            Limpar
          </button>
          <span v-else-if="!localDeadline && !isHabitLocal" class="form-note-inline">Sem prazo</span>
        </div>
        <input
          id="contract-deadline"
          class="folio-input"
          type="date"
          :value="dayOf(localDeadline)"
          @change="localDeadline = dateOf(($event.target as HTMLInputElement).value)"
        />
      </div>
      <div class="folio-field">
        <label class="folio-label" for="contract-effort">Esforço</label>
        <select id="contract-effort" v-model.number="pomodorosPlanned" class="folio-input">
          <option v-for="n in effortOptions" :key="n" :value="n">
            {{ n }} {{ n === 1 ? 'pomodoro' : 'pomodoros' }}
          </option>
        </select>
      </div>
    </div>

    <div class="field-pair">
      <div class="folio-field">
        <label class="folio-label" for="contract-project">Projeto</label>
        <select id="contract-project" v-model="project" class="folio-input">
          <option :value="null">Sem projeto</option>
          <option v-for="option in projectNames" :key="option" :value="option">{{ option }}</option>
        </select>
      </div>
      <div class="folio-field">
        <label class="folio-label" for="contract-work-type">Trabalho</label>
        <select id="contract-work-type" v-model="workType" class="folio-input">
          <option v-for="option in workTypeOptions" :key="option.title" :value="option.value">
            {{ option.title }}
          </option>
        </select>
      </div>
    </div>

    <template v-if="!isHabitLocal">
      <div class="folio-field">
        <label class="folio-label" for="contract-repeat">Repetição</label>
        <select id="contract-repeat" v-model="repeatMode" class="folio-input">
          <option v-for="option in REPEAT_OPTIONS" :key="option.title" :value="option.value">
            {{ option.title }}
          </option>
        </select>
      </div>
      <RepeatDays v-if="repeatMode === 'after-done'" v-model="repeatDays" />
      <TaskReminderField :task="task" class="contract-reminder" @close="emit('close')" />
    </template>

    <button
      type="button"
      class="more-toggle"
      :aria-expanded="more"
      aria-controls="contract-more"
      @click="more = !more"
    >
      <span>Mais detalhes</span>
      <svg class="more-arrow" :class="{ 'is-open': more }" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M6 3.2 10.8 8 6 12.8"
          fill="none"
          stroke="currentColor"
          stroke-width="1.9"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
      </svg>
    </button>
    <div v-show="more" id="contract-more" class="more-body">
      <div v-if="isHabitLocal && (!isSeries || task.seriesScope === 'series')" class="folio-field">
        <label class="folio-label" for="contract-area">Área da vida</label>
        <select id="contract-area" v-model="areaId" class="folio-input">
          <option v-for="option in areaOptions" :key="option.value ?? ''" :value="option.value">
            {{ option.title }}
          </option>
        </select>
      </div>

      <TaskFormKit v-model="kit" :visible="isDeepQuest" />
      <TaskFormTemplates :task="task" :projects="projects" :is-create="create" />
      <slot name="more" />
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import VagueTaskNotice from '~/features/mirror/components/VagueTaskNotice.vue';
import PhoneHallFiligree from '~/features/hall/components/PhoneHallFiligree.vue';
import HabitRuleFields from '~/features/tasks/components/forms/HabitRuleFields.vue';
import RepeatDays from '~/features/tasks/components/forms/RepeatDays.vue';
import TaskReminderField from '~/features/tasks/components/forms/TaskReminderField.vue';
import HabitSeriesControls from '~/features/tasks/components/forms/HabitSeriesControls.vue';
import TaskFormKit from '~/features/tasks/components/forms/TaskFormKit.vue';
import TaskFormTemplates from '~/features/tasks/components/forms/TaskFormTemplates.vue';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import { estimateTaskReward } from '~/features/tasks/composables/taskRow';
import { useTaskForm } from '~/features/tasks/composables/useTaskForm';
import { HABIT_FREQUENCIES } from '~/composables/utils/habitRule';
import { REPEAT_OPTIONS } from '~/composables/utils/repeat';
import { dayKey } from '~/composables/utils/dayKeys';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const props = defineProps<{ task: TaskLike; projects: Project[]; create: boolean }>();
const emit = defineEmits<{ valid: [valid: boolean]; close: [] }>();

const LEVELS = [
  { field: 'difficult', label: 'Dificuldade', aria: 'Dificuldade (4 é a mais alta)' },
  { field: 'priority', label: 'Prioridade', aria: 'Prioridade (4 é a mais alta)' },
] as const;

const more = ref(false);
const criteria = ref<HTMLInputElement | null>(null);
const effortOptions = computed(() => {
  const planned = Math.round(Number(props.task.pomodorosPlanned)) || 1;
  return Array.from({ length: Math.max(6, planned) }, (_, i) => i + 1);
});

const {
  edit,
  name,
  description,
  successCriteria,
  project,
  pomodorosPlanned,
  kit,
  frequency,
  projectNames,
  localDeadline,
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
  isHabit: isHabitTask(props.task),
  onValid: (valid) => emit('valid', valid),
  saveLabel: () => (props.create ? 'Criar contrato' : 'Salvar'),
});

const rewardPreview = computed(() => {
  if (taskKind.value === 'upkeep') return null;
  return estimateTaskReward({
    ...props.task,
    taskKind: taskKind.value,
    difficulty: Number(props.task.difficult) || 1,
    priority: Number(props.task.priority) || 1,
  } as TaskLike);
});

function chooseQuestKind(kind: 'quest' | 'upkeep') {
  if (isHabitLocal.value && !isSeries.value) toggleHabit();
  taskKind.value = kind;
}

function dayOf(value: unknown): string {
  if (!value) return '';
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? '' : dayKey(date);
}
function dateOf(day: string): Date | null {
  return day ? new Date(`${day}T12:00:00`) : null;
}
</script>

<style scoped src="./PhoneTaskForm.css"></style>
