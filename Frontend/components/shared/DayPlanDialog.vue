<template>
  <!-- Plano do dia: o que fazer primeiro, o que está em risco e como encaixar blocos. A tecla H abre -->
  <v-dialog :model-value="isOpen" max-width="680" scrollable @update:model-value="onToggle">
    <v-card v-if="isOpen" class="dp-card" role="dialog" aria-label="Plano do dia">
      <div class="dp-head">
        <h2 class="dp-title">📜 Plano do dia</h2>
        <div class="dp-head-actions">
          <button type="button" class="dp-btn" @click="goToReview">Revisão semanal</button>
          <button type="button" class="dp-close" aria-label="Fechar" @click="close">✕</button>
        </div>
      </div>

      <div class="dp-body">
        <p v-if="isEmpty" class="dp-empty">
          Nada pede pressa hoje. Aproveite para adiantar o que quiser.
        </p>

        <section v-if="blocks.length" class="dp-section" aria-label="Blocos sugeridos">
          <h3>Blocos sugeridos</h3>
          <p class="dp-note">
            Sugestões para hoje ({{ capacityPomodoros }} pomodoros de capacidade); nada é agendado.
          </p>
          <ul class="dp-list">
            <li v-for="block in blocks" :key="block.task._id" class="dp-item">
              <span class="dp-name">{{ block.task.name }}</span>
              <span class="dp-chip"
                >{{ block.pomodoros }} {{ block.pomodoros === 1 ? 'pomodoro' : 'pomodoros' }}</span
              >
              <button
                v-if="pomodoro.isIdle.value"
                type="button"
                class="dp-btn"
                @click="startBlock(block.task._id)"
              >
                Iniciar
              </button>
            </li>
          </ul>
        </section>

        <section v-if="top.length" class="dp-section" aria-label="Para hoje">
          <h3>Para hoje</h3>
          <ul class="dp-list">
            <li v-for="item in top" :key="item.task._id" class="dp-item">
              <span class="dp-name">{{ item.task.name }}</span>
              <span v-for="reason in item.reasons" :key="reason" class="dp-chip">{{ reason }}</span>
            </li>
          </ul>
        </section>

        <section v-if="risks.length" class="dp-section" aria-label="Em risco">
          <h3>Em risco</h3>
          <ul class="dp-list">
            <li v-for="risk in risks" :key="risk.task._id" class="dp-item">
              <span class="dp-name">{{ risk.task.name }}</span>
              <span class="dp-chip dp-chip--risk">{{ risk.reason }}</span>
              <button type="button" class="dp-btn" @click="reschedule(risk)">
                Replanejar para {{ shortDay(risk.suggestedDay) }}
              </button>
            </li>
          </ul>
        </section>

        <section v-if="today.shown.length" class="dp-section" aria-label="Hoje">
          <h3>Hoje</h3>
          <ul class="dp-list">
            <li v-for="item in visibleToday" :key="item.task._id" class="dp-item">
              <span class="dp-name">{{ item.task.name }}</span>
            </li>
          </ul>
          <button v-if="today.hidden.length" type="button" class="dp-more" @click="showAll = !showAll">
            {{ showAll ? 'Mostrar menos' : `mais ${today.hidden.length}` }}
          </button>
        </section>
      </div>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useTaskStore } from '~/stores/task';
import { useSettings } from '~/composables/useSettings';
import { usePomodoro } from '~/composables/usePomodoro';
import { notify } from '~/composables/ui/useNotice';
import {
  closeDayPlan,
  handleDayPlanShortcut,
  useDayPlanDialog,
} from '~/composables/ui/useDayPlanDialog';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { todayKey } from '~/composables/utils/quickAddParser';
import {
  MINUTES_PER_POMODORO,
  atRisk,
  minimalToday,
  suggestBlocks,
  topForToday,
  type RiskItem,
} from '~/composables/utils/dayPlan';

const taskStore = useTaskStore();
const { effective, ensureSettings } = useSettings();
const pomodoro = usePomodoro();
const { isOpen } = useDayPlanDialog();

const showAll = ref(false);
const now = ref(todayKey());

const tasks = computed(() => taskStore.tasks as any[]);
const capacity = computed(() => effective.value.dailyCapacityMinutes);
const capacityPomodoros = computed(() => Math.floor(capacity.value / MINUTES_PER_POMODORO));

const top = computed(() => topForToday(tasks.value, now.value));
const blocks = computed(() => suggestBlocks(tasks.value, now.value, capacity.value));
const risks = computed(() => atRisk(tasks.value, now.value, capacity.value));
const today = computed(() => minimalToday(tasks.value, now.value));
const visibleToday = computed(() =>
  showAll.value ? [...today.value.shown, ...today.value.hidden] : today.value.shown,
);
const isEmpty = computed(() => !top.value.length && !risks.value.length && !today.value.shown.length);

const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

watch(isOpen, (open) => {
  if (!open) return;
  now.value = todayKey(); // o dia pode ter virado desde a última vez
  showAll.value = false;
  void taskStore.loadTasks();
  void ensureSettings();
});

const close = () => closeDayPlan();
const goToReview = () => {
  close();
  openWeeklyReview();
};
const onToggle = (open: boolean) => {
  if (!open) close();
};

async function reschedule(risk: RiskItem) {
  const id = risk.task._id;
  const saved = await taskStore.updateTask(id, { deadline: dayToDeadline(risk.suggestedDay) } as any);
  notify(
    saved
      ? `“${risk.task.name}” foi para ${shortDay(risk.suggestedDay)}.`
      : 'Não foi possível replanejar a tarefa.',
    saved ? 'success' : 'error',
  );
}

function startBlock(id: string) {
  if (pomodoro.startFocus(id)) close();
}

onMounted(() => window.addEventListener('keydown', handleDayPlanShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleDayPlanShortcut));
</script>

<style scoped>
.dp-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.dp-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.8rem 1rem;
  border-bottom: 2px solid hsl(30, 40%, 70%);
}

.dp-title {
  margin: 0;
  font-family: var(--font-guild-title, serif);
  font-size: 1.15rem;
}

.dp-head-actions {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

.dp-close {
  border: 0;
  background: transparent;
  font-size: 1.1rem;
  cursor: pointer;
  color: inherit;
}

.dp-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  overflow-y: auto;
}

.dp-section h3 {
  margin: 0 0 0.35rem;
  font-size: 0.95rem;
  font-family: var(--font-guild-title, serif);
}

.dp-note,
.dp-empty {
  margin: 0 0 0.4rem;
  font-size: 0.82rem;
  color: hsl(30, 30%, 38%);
}

.dp-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.dp-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.5rem;
  border-radius: 8px;
  background: hsl(38, 60%, 96%);
  border: 1px solid hsl(30, 40%, 75%);
}

.dp-name {
  flex: 1 1 12rem;
  font-weight: 600;
}

.dp-chip {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: hsl(38, 60%, 82%);
  border: 1px solid hsl(30, 45%, 55%);
  font-size: 0.75rem;
}

.dp-chip--risk {
  background: hsl(355, 70%, 90%);
  border-color: hsl(355, 50%, 50%);
}

.dp-btn,
.dp-more {
  height: 30px;
  padding: 0 0.7rem;
  border-radius: 8px;
  border: 1px solid hsl(30, 45%, 40%);
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
  cursor: pointer;
  font-size: 0.8rem;
}

.dp-more {
  margin-top: 0.35rem;
  background: hsl(38, 50%, 85%);
  color: inherit;
}
</style>
