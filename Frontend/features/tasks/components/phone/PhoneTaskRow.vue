<!-- Uma missão em uma linha, no celular: selo com a prioridade, título e "Hoje · 52 min · Projeto". O hábito aberto
     mantém os botões que tem no cartão (feito, pular, retomar). -->
<template>
  <article class="ph-card task-row" :class="{ 'is-done': done }" :data-task-id="task._id ?? task.id">
    <button type="button" class="row-open" @click="emit('open')">
      <span class="ph-seal" :class="sealClass" aria-hidden="true">{{ seal }}</span>
      <span class="ph-card-text">
        <span class="ph-card-title">{{ task.name }}</span>
        <span class="ph-card-meta">
          <span :class="{ 'is-late': late }">{{ paused ? 'Em pausa' : (goal ?? stateText(task)) }}</span>
          <template v-for="part in details" :key="part"> · {{ part }}</template>
        </span>
      </span>
    </button>
    <button
      v-if="!done && !paused && !waiting"
      type="button"
      class="row-play"
      :aria-label="`Começar foco em ${task.name}`"
      title="Começar foco"
      @click.stop="playTask(task)"
    >
      <PhoneIcon name="play" :size="16" tone="light" />
    </button>
    <div v-if="habit && !done" class="row-actions">
      <button v-if="paused" type="button" class="row-btn" :disabled="isLoading" @click="resume">
        Retomar
      </button>
      <template v-else>
        <button type="button" class="row-btn is-main" :disabled="isLoading" @click="complete">
          ✓ Feito
        </button>
        <button type="button" class="row-btn" :disabled="isLoading" @click="skip">Pular</button>
      </template>
    </div>
    <div v-if="waiting" class="row-actions">
      <button type="button" class="row-btn" @click="arrived">Chegou</button>
    </div>
    <div v-else-if="startHelp" class="row-actions">
      <button type="button" class="row-btn" @click="openStart">
        {{ startHelp.status === 'asking' ? 'Ajudou a começar?' : 'Difícil começar?' }}
      </button>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneIcon from '~/components/phone/PhoneIcon.vue';
import { playTask } from '~/composables/usePlayTask';
import { isTaskLate } from '~/features/tasks/composables/cardAccents';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import { stateText, minutesText, projectName } from '~/features/tasks/composables/taskRow';
import { useHabitCard } from '~/features/tasks/composables/useHabitCard';
import { shortRepeatLabel } from '~/composables/utils/repeat';
import { goalStatus, streakUnit } from '~/composables/utils/habitRule';
import { priorityBucket } from '~/composables/utils/taskFilters';
import { notify } from '~/composables/ui/useNotice';
import { isWaiting } from '~/composables/utils/waiting';
import { todayKey } from '~/composables/utils/dayKeys';
import { isTaskDone } from '~/composables/utils/taskDates';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';
import type { Project } from '~/models/Project';

const props = defineProps<{ task: TaskLike; projects: Project[] }>();
const emit = defineEmits<{ open: []; 'habit-complete': [id: string]; 'habit-skip': [id: string] }>();

const { helpOf, request: requestStart } = useStartHelps();
const startHelp = computed(() => helpOf(props.task));
function openStart() {
  requestStart(props.task);
  emit('open');
}

const taskStore = useTaskStore();
const done = computed(() => isTaskDone(props.task));
const habit = computed(() => isHabitTask(props.task));
const paused = computed(() => habit.value && props.task.shelf === 'paused' && !done.value);
const goal = computed(() => (done.value ? null : goalStatus(props.task, todayKey())));
const waiting = computed(() => isWaiting(props.task));
async function arrived() {
  try {
    await taskStore.endWaiting(id());
    notify('De volta ao mural, valendo de novo.', 'success');
  } catch {
    notify('Não foi possível tirar da espera agora. Tente de novo.', 'error');
  }
}
const late = computed(() => !paused.value && isTaskLate(props.task));

const seal = computed(() => (done.value ? '✓' : `P${Number(props.task.priority) || 1}`));
const sealClass = computed(() => {
  if (done.value) return 'is-green';
  return priorityBucket(props.task.priority) === 'high' ? 'is-red' : '';
});

const details = computed(() => {
  const parts: string[] = [];
  if (props.task.repeat) parts.push(shortRepeatLabel(props.task.repeat));
  const minutes = minutesText(props.task.pertExpectedMinutes);
  if (minutes) parts.push(minutes);
  const steps = Array.isArray(props.task.checklist) ? props.task.checklist : [];
  if (steps.length)
    parts.push(
      `${steps.filter((s) => typeof s === 'object' && s?.completed).length}/${steps.length} passos`,
    );
  if (habit.value) {
    const summary = taskStore.getHabitSummary(props.task.parentRecurringId ?? '');
    const streak = Number(summary?.currentStreak) || 0;
    if (streak > 0) parts.push(`🔥 ${streak}${streakUnit(props.task.recurringRule)}`);
  }
  const project = projectName(props.task, props.projects);
  if (project) parts.push(project);
  return parts;
});

const id = () => String(props.task._id ?? props.task.id);
const { isLoading, complete, skip, resume } = useHabitCard(id, {
  onComplete: () => emit('habit-complete', id()),
  onSkip: () => emit('habit-skip', id()),
});
</script>

<style scoped>
.task-row {
  flex-wrap: wrap;
  padding: 0;
}

.task-row.is-done {
  opacity: 0.82;
}

.row-open {
  display: flex;
  flex: 1 1 0;
  align-items: center;
  gap: 11px;
  min-width: 0;
  min-height: 66px;
  padding: 10px 8px 10px 12px;
  text-align: left;
}

.row-play {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  margin-right: 10px;
  border: 1.5px solid #c9964c;
  border-radius: 50%;
  background: linear-gradient(180deg, #a22f1f, #6a190f);
  box-shadow:
    inset 0 1px 0 rgba(255, 228, 180, 0.3),
    0 2px 5px rgba(0, 0, 0, 0.28);
  color: #fff1d4;
}

.row-play:active {
  transform: scale(0.95);
}

.row-open:focus-visible,
.row-play:focus-visible,
.row-btn:focus-visible {
  outline: 3px solid #b0451f;
  outline-offset: -3px;
  border-radius: 6px;
}

.row-play:focus-visible {
  border-radius: 50%;
}

.row-actions {
  display: flex;
  gap: 8px;
  width: 100%;
  padding: 0 12px 10px 59px;
}

.row-btn {
  flex: 1;
  min-height: 44px;
  border: 1.5px solid #7b5433;
  border-radius: 7px;
  color: #3b220f;
  font: 600 0.88rem var(--font-guild-body);
}

.row-btn.is-main {
  border-color: #1f6b40;
  background: #1f6b40;
  color: #fff3dd;
}

.row-btn:disabled {
  opacity: 0.55;
}
</style>
