<template>
  <div key="view-content" class="card-content">
    <div ref="titleRef" class="title" :title="isTruncated ? task.name : ''">
      <strong>{{ task.name }}</strong>
    </div>

    <template v-if="waiting">
      <div class="meta-line waiting-for" :title="waitingText(task)">
        <span>{{ waitingText(task) }}</span>
      </div>
      <div v-if="followUp" class="meta-line" :class="{ 'is-follow-up': followUpDue(task, today) }">
        {{ followUp }}
      </div>
    </template>
    <div v-else class="meta-line">
      <span class="deadline-text" :class="{ 'is-late': isLate && !isDone }">
        {{ displayDeadline }}
      </span>
      <span v-if="task.pertExpectedMinutes" class="meta-sep">·</span>
      <span v-if="task.pertExpectedMinutes" class="meta-time">{{ task.pertExpectedMinutes }}min</span>
    </div>
    <div v-if="task.repeat" class="meta-line" :title="repeatLabel(task.repeat)">
      {{ shortRepeatLabel(task.repeat) }}
    </div>

    <div v-if="!isDone && hasThreat" class="badge-row">
      <TaskThreatBadge
        :due-date="task.deadline || task.dueDate"
        :status="task.status"
        :kind="task.kind"
      />
    </div>

    <div class="center-zone">
      <p v-if="task.description" class="description" :title="task.description">
        {{ task.description }}
      </p>
      <div v-else class="crest-wrapper" :class="emblemMeta.cls" :title="emblemMeta.label">
        <span class="crest-wing" aria-hidden="true" />
        <div class="crest-frame">
          <CrestIcon :kind="emblemMeta.key" :faded="isDone" />
        </div>
        <span class="crest-wing" aria-hidden="true" />
      </div>

      <div v-if="statsLabel" class="stats-line">
        <span class="stats-ornament">✦</span> {{ statsLabel }} <span class="stats-ornament">✦</span>
      </div>
    </div>

    <button v-if="waiting" type="button" class="start-help" @click.stop="arrived">Chegou</button>
    <button v-else-if="startHelp" type="button" class="start-help" @click="requestStart(task)">
      {{ startHelp.status === 'asking' ? 'Ajudou a começar?' : 'Difícil começar?' }}
    </button>

    <div class="card-footer">
      <div v-if="checklistTotal > 0" class="checklist-row">
        <span class="checklist-label" :class="{ 'is-done': isChecklistDone }">
          ✓ {{ checklistCompleted }}/{{ checklistTotal }}
        </span>
        <div class="checklist-track">
          <div
            class="checklist-fill"
            :class="{ 'is-done': isChecklistDone }"
            :style="{ width: `${checklistPercent}%` }"
          />
        </div>
      </div>

      <div class="action-row">
        <SvgEffortButton v-if="canPlay" class="play-btn" @click="handleEffort" />
        <div class="stars-row">
          <template v-for="i in maxStars" :key="i">
            <v-img
              :src="i <= task.pomodorosDid ? 'svg/star-full.svg' : 'svg/star.svg'"
              alt="Star"
              width="14"
              class="star-icon"
            />
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, nextTick, watch, onBeforeUnmount, computed } from 'vue';
import SvgEffortButton from '~/components/ui/svg/EffortButton.vue';
import TaskThreatBadge from '~/features/rpg/components/TaskThreatBadge.vue';
import CrestIcon from '~/features/tasks/components/board/CrestIcon.vue';
import { useRpgEntities } from '~/composables/useRpgEntities';
import { useStartHelps } from '~/features/mirror/composables/useStartHelps';
import { repeatLabel, shortRepeatLabel } from '~/composables/utils/repeat';
import { playTask } from '~/composables/usePlayTask';
import { notify } from '~/composables/ui/useNotice';
import { todayKey } from '~/composables/utils/dayKeys';
import { followUpDue, followUpText, isWaiting, waitingText } from '~/composables/utils/waiting';
import { useTaskStore } from '~/stores/task';

const { task } = defineProps({
  task: {
    type: Object,
    required: true,
  },
});
defineEmits(['fall-complete']);

const { entitiesByTaskId } = useRpgEntities();

// o clique segue para a folha, que abre já na aba "Começar"
const { helpOf, request: requestStart } = useStartHelps();
const startHelp = computed(() => helpOf(task));

// depende de alguém ou de algo: no lugar do prazo, quem falta e quando cobrar
const taskStore = useTaskStore();
const waiting = computed(() => isWaiting(task));
const today = todayKey();
const followUp = computed(() => followUpText(task, today));
async function arrived() {
  try {
    await taskStore.endWaiting(String(task._id ?? task.id));
    notify('De volta ao mural, valendo de novo.', 'success');
  } catch {
    notify('Não foi possível tirar da espera agora. Tente de novo.', 'error');
  }
}

const titleRef = ref(null);
const isTruncated = ref(false);
let resizeObserver = null;

const isDone = computed(() => Boolean(task.isConcluded) || task.status === 'done');
const canPlay = computed(() => !isDone.value && !waiting.value && task.status === 'doing');
const isUpkeep = computed(() => task.kind === 'upkeep');
const isHabit = computed(
  () => task.microTaskType === 'habit' || Boolean(task.parentRecurringId) || Boolean(task.recurringRule),
);
const isBoss = computed(() => {
  const id = task._id || task.id;
  return Boolean(id && entitiesByTaskId.value[id]?.kind === 'boss');
});

const emblemMeta = computed(() => {
  if (isBoss.value) return { key: 'boss', label: 'Chefe de Fase', cls: 'is-boss' };
  if (isHabit.value) return { key: 'habit', label: 'Hábito recorrente', cls: 'is-habit' };
  if (isUpkeep.value) return { key: 'upkeep', label: 'Manutenção', cls: 'is-upkeep' };
  return { key: 'quest', label: 'Missão', cls: 'is-quest' };
});

const statsLabel = computed(() => {
  const parts = [];
  const diff = Number(task.difficult);
  const prio = Number(task.priority);
  if (Number.isFinite(diff) && diff > 0) parts.push(`Nv.${diff}`);
  if (Number.isFinite(prio) && prio > 0) parts.push(`P${prio}`);
  return parts.join(' · ');
});

const checklistTotal = computed(() => {
  if (!task.checklist || !Array.isArray(task.checklist)) return 0;
  return task.checklist.length;
});

const checklistCompleted = computed(() => {
  if (!task.checklist || !Array.isArray(task.checklist)) return 0;
  return task.checklist.filter((it) => (typeof it === 'object' ? Boolean(it.completed) : false)).length;
});

const checklistPercent = computed(() =>
  checklistTotal.value > 0 ? Math.round((checklistCompleted.value / checklistTotal.value) * 100) : 0,
);

const isChecklistDone = computed(
  () => checklistTotal.value > 0 && checklistCompleted.value >= checklistTotal.value,
);

const maxStars = computed(() => Math.min(Math.max(Number(task.pomodorosPlanned) || 1, 1), 6));

const deadlineDayDiff = computed(() => {
  if (!task.deadline) return null;
  const now = new Date();
  const d = new Date(task.deadline);
  if (Number.isNaN(d.getTime())) return null;
  d.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  return Math.round((d.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
});

const isLate = computed(() => deadlineDayDiff.value !== null && deadlineDayDiff.value < 0);

const hasThreat = computed(() => {
  if (isDone.value || waiting.value || task.kind === 'upkeep' || !task.deadline) return false;
  const dueMs = new Date(task.deadline).getTime();
  return Number.isFinite(dueMs) && (dueMs - Date.now()) / 3_600_000 < 24;
});

const displayDeadline = computed(() => {
  if (!task.deadline) return 'Sem prazo';
  const diff = deadlineDayDiff.value;
  if (diff === null) return '—';
  if (isDone.value) {
    const d = new Date(task.deadline);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
  }
  if (diff < 0) return 'Atrasada';
  if (diff === 0) return 'Hoje';
  if (diff === 1) return 'Amanhã';
  const d = new Date(task.deadline);
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
});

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
  () => task.name,
  () => nextTick(checkTruncated),
);

function handleEffort() {
  if (!canPlay.value) return;
  playTask(task);
}
</script>

<style scoped>
.card-content {
  position: absolute;
  inset: 0;
  z-index: 4;
  display: flex;
  flex-direction: column;
  padding: 1.3rem 1.05rem 0.78rem;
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
  font-size: 14.5px;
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
  gap: 0.25rem;
  font-size: 10px;
  color: #5d4037;
}

.deadline-text.is-late {
  color: #a61c1c;
  font-weight: 700;
}

.waiting-for span {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.is-follow-up {
  color: #6e3208;
  font-weight: 700;
}

.meta-sep {
  opacity: 0.6;
}

.badge-row {
  display: flex;
  justify-content: center;
}

.badge-row :deep(.task-threat-badge) {
  background: rgba(166, 28, 28, 0.14);
  color: #8b1c1c;
  border-color: rgba(166, 28, 28, 0.38);
  font-size: 9px;
  padding: 1px 5px;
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

.description {
  margin: 0;
  text-align: center;
  font-size: 9.8px;
  line-height: 1.25;
  font-style: italic;
  color: #5a3820;
  display: -webkit-box;
  -webkit-line-clamp: 2;
  line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  text-overflow: ellipsis;
  word-break: break-word;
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
  width: 68px;
  height: 68px;
  max-height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
}

.stats-line {
  flex-shrink: 0;
  font-size: 9px;
  line-height: 1.1;
  letter-spacing: 0.05em;
  color: #5c3415;
}

.stats-ornament {
  color: #9c6f28;
  font-size: 7.5px;
}

.start-help {
  flex-shrink: 0;
  align-self: center;
  padding: 3px 8px;
  border: 1.2px solid rgba(110, 50, 8, 0.55);
  border-radius: 6px;
  background: rgba(250, 236, 198, 0.75);
  color: #6e1a0c;
  font-family: inherit;
  font-size: 12.5px;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
}

.start-help:hover {
  background: #fbeec9;
  border-color: #6e3208;
}

.start-help:focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 1px;
}

.card-footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 0.16rem;
}
.checklist-row {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 0 0.15rem;
}

.checklist-label {
  flex-shrink: 0;
  font-size: 9.5px;
  color: #4a2810;
  white-space: nowrap;
}

.checklist-label.is-done {
  color: #2e6b27;
}

.checklist-track {
  flex: 1;
  height: 4px;
  border-radius: 999px;
  background: rgba(92, 58, 30, 0.18);
  overflow: hidden;
}

.checklist-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #b86b1b, #7c3f09);
}

.checklist-fill.is-done {
  background: #2e7d32;
}

.action-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-height: 26px;
}

.stars-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
}

.star-icon {
  flex: 0 0 14px;
  max-width: 14px;
}

.play-btn {
  flex-shrink: 0;
}
</style>
