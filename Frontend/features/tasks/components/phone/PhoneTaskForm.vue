<!--
  O contrato em tela cheia, no celular: uma coluna, campos nativos (o teclado e o calendário do aparelho) e, em
  "Mais detalhes", o que se usa menos. A lógica é a mesma da folha do computador (`useTaskForm`).
-->
<template>
  <form class="phone-form" @submit.prevent>
    <div class="label-row">
      <label class="ph-label" for="contract-name">Título</label>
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
      class="ph-input is-title"
      rows="2"
      enterkeyhint="done"
      @keydown.enter.prevent="($event.target as HTMLElement).blur()"
    ></textarea>
    <p v-if="enrichNotice" class="form-note" role="status">{{ enrichNotice }}</p>

    <label class="ph-label" for="contract-description">Descrição</label>
    <textarea id="contract-description" v-model="description" class="ph-input" rows="3"></textarea>

    <label class="ph-label" for="contract-criteria">Critério de sucesso</label>
    <input
      id="contract-criteria"
      ref="criteria"
      v-model="successCriteria"
      class="ph-input"
      type="text"
      placeholder="Como saber que deu certo?"
    />
    <VagueTaskNotice v-if="create" :task="task" @write="criteria?.focus()" />

    <span class="ph-label">Tipo</span>
    <div class="ph-chips is-wrap" role="group" aria-label="Tipo de missão">
      <button
        v-for="kind in KINDS"
        :key="kind.value"
        type="button"
        class="ph-chip"
        :aria-pressed="taskKind === kind.value"
        @click="taskKind = kind.value"
      >
        {{ kind.label }}
      </button>
      <button
        v-if="!isSeries"
        type="button"
        class="ph-chip"
        :aria-pressed="isHabitLocal"
        @click="toggleHabit"
      >
        Hábito
      </button>
    </div>

    <template v-if="taskKind === 'upkeep'">
      <label class="ph-label" for="contract-pillar">Cuida de</label>
      <select id="contract-pillar" v-model="taskPillar" class="ph-input">
        <option v-for="option in pillarOptions" :key="option.value" :value="option.value">
          {{ option.title }}
        </option>
      </select>
    </template>

    <template v-if="isHabitLocal && task.recurringRule">
      <label class="ph-label" for="contract-frequency">Repete</label>
      <select
        id="contract-frequency"
        v-model="frequency"
        class="ph-input"
        :disabled="isSeries && task.seriesScope !== 'series'"
      >
        <option v-for="option in HABIT_FREQUENCIES" :key="option.value" :value="option.value">
          {{ option.title }}
        </option>
      </select>
      <HabitSeriesControls v-if="isSeries" :task="task" @changed="emit('close')" />
      <HabitRuleFields :task="task" :is-series="isSeries" />
    </template>

    <div class="field-pair">
      <div>
        <label class="ph-label" for="contract-deadline">{{ startsGoal ? 'Começa em' : 'Prazo' }}</label>
        <input
          id="contract-deadline"
          class="ph-input"
          type="date"
          :value="dayOf(localDeadline)"
          @change="localDeadline = dateOf(($event.target as HTMLInputElement).value)"
        />
        <button
          v-if="localDeadline && !isHabitLocal"
          type="button"
          class="ai-btn"
          @click="localDeadline = null"
        >
          Deixar sem prazo
        </button>
        <p v-else-if="!localDeadline && !isHabitLocal" class="form-note">Sem prazo</p>
      </div>
      <div>
        <label class="ph-label" for="contract-effort">Esforço</label>
        <select id="contract-effort" v-model.number="pomodorosPlanned" class="ph-input">
          <option v-for="n in effortOptions" :key="n" :value="n">
            {{ n }} {{ n === 1 ? 'pomodoro' : 'pomodoros' }}
          </option>
        </select>
      </div>
    </div>

    <template v-if="!isHabitLocal">
      <label class="ph-label" for="contract-repeat">Repetição</label>
      <select id="contract-repeat" v-model="repeatMode" class="ph-input">
        <option v-for="option in REPEAT_OPTIONS" :key="option.title" :value="option.value">
          {{ option.title }}
        </option>
      </select>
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
      <span class="more-arrow" :class="{ 'is-open': more }" aria-hidden="true">›</span>
    </button>
    <div v-show="more" id="contract-more">
      <label class="ph-label" for="contract-project">Projeto</label>
      <select id="contract-project" v-model="project" class="ph-input">
        <option :value="null">Sem projeto</option>
        <option v-for="option in projectNames" :key="option" :value="option">{{ option }}</option>
      </select>

      <!-- a área é do hábito, não de um dia dele -->
      <template v-if="isHabitLocal && (!isSeries || task.seriesScope === 'series')">
        <label class="ph-label" for="contract-area">Área da vida</label>
        <select id="contract-area" v-model="areaId" class="ph-input">
          <option v-for="option in areaOptions" :key="option.value ?? ''" :value="option.value">
            {{ option.title }}
          </option>
        </select>
      </template>

      <label class="ph-label" for="contract-work-type">Tipo de trabalho</label>
      <select id="contract-work-type" v-model="workType" class="ph-input">
        <option v-for="option in workTypeOptions" :key="option.title" :value="option.value">
          {{ option.title }}
        </option>
      </select>

      <template v-for="level in LEVELS" :key="level.field">
        <span class="ph-label">{{ level.label }}</span>
        <div class="levels" role="group" :aria-label="level.label">
          <button
            v-for="n in 4"
            :key="n"
            type="button"
            class="ph-chip"
            :aria-pressed="Number(task[level.field]) === n"
            @click="edit({ [level.field]: n })"
          >
            {{ n }}
          </button>
        </div>
      </template>

      <TaskFormKit v-model="kit" :visible="isDeepQuest" />
      <TaskFormTemplates :task="task" :projects="projects" :is-create="create" />
      <slot name="more" />
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import VagueTaskNotice from '~/features/mirror/components/VagueTaskNotice.vue';
import HabitRuleFields from '~/features/tasks/components/forms/HabitRuleFields.vue';
import RepeatDays from '~/features/tasks/components/forms/RepeatDays.vue';
import TaskReminderField from '~/features/tasks/components/forms/TaskReminderField.vue';
import HabitSeriesControls from '~/features/tasks/components/forms/HabitSeriesControls.vue';
import TaskFormKit from '~/features/tasks/components/forms/TaskFormKit.vue';
import TaskFormTemplates from '~/features/tasks/components/forms/TaskFormTemplates.vue';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import { useTaskForm } from '~/features/tasks/composables/useTaskForm';
import { HABIT_FREQUENCIES } from '~/composables/utils/habitRule';
import { REPEAT_OPTIONS } from '~/composables/utils/repeat';
import { dayKey } from '~/composables/utils/dayKeys';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const props = defineProps<{ task: TaskLike; projects: Project[]; create: boolean }>();
const emit = defineEmits<{ valid: [valid: boolean]; close: [] }>();

const KINDS = [
  { value: 'quest', label: 'Missão' },
  { value: 'upkeep', label: 'Manutenção' },
] as const;
const LEVELS = [
  { field: 'priority', label: 'Prioridade (4 é a mais alta)' },
  { field: 'difficult', label: 'Dificuldade (4 é a mais alta)' },
] as const;

const more = ref(false);
const criteria = ref<HTMLInputElement | null>(null);
/** um projeto pode planejar mais que 6 pomodoros: o valor da missão nunca some da lista */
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

/** o campo de data nativo fala em AAAA-MM-DD, no fuso da pessoa */
function dayOf(value: unknown): string {
  if (!value) return '';
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? '' : dayKey(date);
}
function dateOf(day: string): Date | null {
  return day ? new Date(`${day}T12:00:00`) : null;
}
</script>

<style scoped>
.contract-reminder {
  margin-top: 12px;
  font-size: 0.95rem;
}

.label-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
}

.ai-btn {
  min-height: 44px;
  padding: 0 4px;
  color: #6b1a10;
  font: 600 0.82rem var(--font-guild-body);
}

.ph-input.is-title {
  font-weight: 600;
  resize: none;
}

.form-note {
  margin: 6px 2px 0;
  color: #5b3d22;
  font-size: 0.82rem;
}

.field-pair {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}

.levels {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.more-toggle {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  min-height: 46px;
  margin-top: 16px;
  padding: 0 14px;
  border: 1.5px solid #9f753e;
  border-radius: 7px;
  background: linear-gradient(180deg, rgba(255, 248, 232, 0.56), rgba(226, 200, 152, 0.44));
  box-shadow: inset 0 1px 0 rgba(255, 252, 242, 0.65);
  color: #2f1809;
  font: 600 0.92rem var(--font-guild-body);
}

.more-arrow {
  font-size: 1.4rem;
  line-height: 1;
  transition: transform 0.16s ease;
}

.more-arrow.is-open {
  transform: rotate(90deg);
}

/* peças que nasceram para a folha do computador: letra e alvo do tamanho do dedo */
.phone-form :deep(:is(.tft-input, .rule-input, .kit-add input)) {
  box-sizing: border-box;
  min-height: 46px;
  padding: 8px 12px;
  border: 1.5px solid #a98457;
  border-radius: 7px;
  background: #fff8e6;
  color: #2d1a0c;
  font: 400 1rem/1.4 var(--font-guild-body);
}

.phone-form
  :deep(
    :is(
      .tft-btn,
      .rule-btn,
      .series-btn,
      .scope-pill,
      .day-chip,
      .kit-add-btn,
      .kit-remove,
      .exceptions button
    )
  ) {
  min-width: 44px;
  min-height: 44px;
  font-size: 0.88rem;
}

.phone-form :deep(:is(.tft, .repeat-days, .habit-rule, .series-controls, .kit-editor)) {
  margin-top: 14px;
  font-family: var(--font-guild-body);
  font-size: 0.9rem;
}

.phone-form :deep(:is(.rule-line, .days, .tft-save, .kit-add, .scope)) {
  flex-wrap: wrap;
}
</style>
