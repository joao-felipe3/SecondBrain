<template>
  <div key="habit-view-content" class="card-content">
    <div ref="titleRef" class="title" :title="isTruncated ? habit.name : ''">
      <strong>{{ habit.name }}</strong>
    </div>

    <div class="meta-line">
      <span class="deadline-text" :class="{ 'is-late': isLate && !isDone }">
        {{ displayDeadline }}
      </span>
      <span class="meta-sep">·</span>
      <span>{{ recurrenceLabel }}</span>
      <template v-if="habit.pertExpectedMinutes">
        <span class="meta-sep">·</span>
        <span>{{ habit.pertExpectedMinutes }}min</span>
      </template>
    </div>

    <div class="center-zone">
      <div class="crest-wrapper" title="Hábito recorrente">
        <span class="crest-wing" aria-hidden="true" />
        <div class="crest-frame">
          <CrestIcon kind="habit" :faded="isDone" />
        </div>
        <span class="crest-wing" aria-hidden="true" />
      </div>
    </div>

    <div class="card-footer">
      <div class="habit-stats-row">
        <span
          class="streak-pill"
          :class="{ 'is-hot': currentStreak > 0 }"
          title="Vezes seguidas e aderência"
        >
          🔥 {{ currentStreak }}{{ streakUnit(habit.recurringRule)
          }}<template v-if="adherencePercent > 0"> · {{ adherencePercent }}%</template>
        </span>
        <span v-if="checklistTotal > 0" class="checklist-pill">
          ✓ {{ checklistCompleted }}/{{ checklistTotal }}
        </span>
      </div>

      <div v-if="isPaused" class="habit-actions">
        <button
          type="button"
          class="habit-btn is-complete"
          :disabled="isLoading"
          title="Retomar o hábito, de hoje em diante"
          @click.stop="handleResume"
        >
          Retomar
        </button>
      </div>
      <div v-else-if="!isDone" class="habit-actions">
        <button
          type="button"
          class="habit-btn is-complete"
          :disabled="isLoading"
          title="Concluir hoje"
          @click.stop="handleComplete"
        >
          ✓ Feito
        </button>
        <button
          type="button"
          class="habit-btn is-skip"
          :disabled="isLoading"
          title="Pular hoje"
          @click.stop="handleSkip"
        >
          Pular
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, nextTick, watch, onBeforeUnmount, computed } from 'vue';
import CrestIcon from '~/features/tasks/components/board/CrestIcon.vue';
import { notify } from '~/composables/ui/useNotice';
import { shortRuleLabel, streakUnit } from '~/composables/utils/habitRule';
import { useTaskStore } from '~/stores/task';

const { habit } = defineProps({
  habit: {
    type: Object,
    required: true,
  },
});
const emit = defineEmits(['complete-habit', 'skip-habit']);

const taskStore = useTaskStore();
const titleRef = ref(null);
const isTruncated = ref(false);
const isLoading = ref(false);
let resizeObserver = null;

const isDone = computed(() => Boolean(habit?.isConcluded) || habit?.status === 'done');

const isPaused = computed(() => habit?.shelf === 'paused' && !isDone.value);

// a sequência é da série e vem do painel de hábitos
const streakData = computed(
  () => taskStore.getHabitSummary(habit?.parentRecurringId) ?? habit?.streakData,
);
const currentStreak = computed(() => Number(streakData.value?.currentStreak) || 0);
const adherencePercent = computed(() => Number(streakData.value?.aderencePercent) || 0);

const checklistTotal = computed(() => (Array.isArray(habit?.checklist) ? habit.checklist.length : 0));
const checklistCompleted = computed(() => {
  if (!Array.isArray(habit?.checklist)) return 0;
  return habit.checklist.filter((it) => (typeof it === 'object' ? Boolean(it?.completed) : false))
    .length;
});

const deadlineDayDiff = computed(() => {
  if (!habit?.deadline) return null;
  const now = new Date();
  const d = new Date(habit.deadline);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
});

const isLate = computed(
  () => !isPaused.value && deadlineDayDiff.value !== null && deadlineDayDiff.value < 0,
);

const displayDeadline = computed(() => {
  if (isPaused.value) return 'Em pausa';
  if (!habit?.deadline) return 'Sem data';
  const diff = deadlineDayDiff.value;
  if (diff === null) return '—';
  if (isDone.value) {
    const d = new Date(habit.deadline);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  if (diff < 0) return 'Atrasado';
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  const d = new Date(habit.deadline);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
});

const recurrenceLabel = computed(() => shortRuleLabel(habit?.recurringRule));

function checkTruncated() {
  const el = titleRef.value;
  if (!el) {
    isTruncated.value = false;
    return;
  }
  isTruncated.value = el.scrollHeight > el.clientHeight || el.scrollWidth > el.clientWidth;
}

onMounted(() => {
  nextTick(checkTruncated);
  window.addEventListener('resize', checkTruncated);
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(checkTruncated);
    if (titleRef.value) resizeObserver.observe(titleRef.value);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', checkTruncated);
  if (resizeObserver) resizeObserver.disconnect();
});

watch(
  () => habit.name,
  () => nextTick(checkTruncated),
);

async function handleComplete() {
  isLoading.value = true;
  try {
    const result = await taskStore.handleRecurringCompletion(habit._id);
    if (result.success) {
      emit('complete-habit', habit._id);
    }
  } finally {
    isLoading.value = false;
  }
}

async function handleResume() {
  isLoading.value = true;
  try {
    const result = await taskStore.changeHabitSeries(habit._id, 'resume');
    if (result.success) notify('Hábito retomado, de hoje em diante.', 'success');
    else notify('Não foi possível retomar o hábito agora. Tente de novo.', 'error');
  } finally {
    isLoading.value = false;
  }
}

async function handleSkip() {
  isLoading.value = true;
  try {
    const result = await taskStore.skipRecurringTask(habit._id);
    if (result.success) {
      emit('skip-habit', habit._id);
    }
  } finally {
    isLoading.value = false;
  }
}
</script>

<style scoped>
.card-content {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  padding: 1.3rem 1rem 0.78rem;
  box-sizing: border-box;
  color: #3e2723;
  font-family: 'Irish Grover', cursive;
  overflow: hidden;
  font-size: 11px;
  line-height: 1.25;
  gap: 0.18rem;
}

.title {
  flex-shrink: 0;
  text-align: center;
  font-size: 14px;
  line-height: 1.18;
  color: #2e1606;
  text-shadow: 0 1px 0 rgba(255, 244, 214, 0.7);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-word;
}

.meta-line {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.22rem;
  font-size: 9.8px;
  color: #5d4037;
}

.deadline-text.is-late {
  color: #a61c1c;
  font-weight: 700;
}

.meta-sep {
  opacity: 0.6;
}

.center-zone {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  overflow: hidden;
}

.crest-wrapper {
  flex: 1;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  gap: 4px;
}

.crest-wing {
  flex: 1;
  height: 1.5px;
  max-width: 22px;
  background: linear-gradient(90deg, transparent, rgba(139, 90, 25, 0.55), transparent);
}

.crest-frame {
  flex: 0 0 auto;
  width: 56px;
  height: 56px;
  max-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.habit-stats-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
}

.streak-pill,
.checklist-pill {
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 1px 7px;
  border-radius: 999px;
  font-size: 9.2px;
  line-height: 1.2;
  color: #5c3415;
  background: rgba(92, 58, 30, 0.12);
  border: 1px solid rgba(92, 58, 30, 0.24);
  white-space: nowrap;
}

.streak-pill.is-hot {
  color: #7c2d12;
  background: rgba(245, 158, 11, 0.25);
  border-color: rgba(180, 83, 9, 0.45);
}

.card-footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
}

.habit-actions {
  display: flex;
  gap: 5px;
  justify-content: center;
}

.habit-btn {
  flex: 1;
  padding: 4px 6px;
  border-radius: 7px;
  font-family: 'Irish Grover', cursive;
  font-size: 10px;
  line-height: 1.1;
  cursor: pointer;
  transition:
    filter 0.15s ease,
    transform 0.12s ease;
}

.habit-btn:hover:not(:disabled) {
  filter: brightness(1.08);
  transform: translateY(-1px);
}

.habit-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.habit-btn.is-complete {
  background: linear-gradient(180deg, #3f7d36 0%, #2b5924 100%);
  color: #f6f0dc;
  border: 1px solid #1e4019;
}

.habit-btn.is-skip {
  background: rgba(248, 234, 202, 0.72);
  color: #4a2810;
  border: 1px solid rgba(92, 58, 30, 0.38);
}
</style>
