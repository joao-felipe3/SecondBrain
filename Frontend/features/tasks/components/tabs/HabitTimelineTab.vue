<template>
  <div class="habit-timeline-tab">
    <h1 class="tab-title text-center py-1">📅 Timeline</h1>

    <div class="timeline-header">
      <button type="button" class="btn-period" @click="goToPreviousPeriod">← Anterior</button>
      <span class="period-label">{{ periodLabel }}</span>
      <button
        type="button"
        class="btn-period"
        :disabled="currentPeriodOffset === 0"
        @click="goToNextPeriod"
      >
        Próximo →
      </button>
    </div>

    <div v-if="!hasRealHistory" class="empty-history-banner">
      Hábito novo — o histórico real será preenchido conforme você concluir os dias.
    </div>

    <div class="weeks-grid">
      <div v-for="week in weeks" :key="week.id" class="week-card">
        <div class="week-header">
          <span class="week-label">{{ week.label }}</span>
          <span class="week-completion"
            >{{ week.completions }}/{{
              weekly ? timesPerWeek(task?.recurringRule) : week.trackedDays || 0
            }}</span
          >
        </div>

        <div class="days-row">
          <div
            v-for="day in week.days"
            :key="day.id"
            class="day-cell"
            :class="[day.status, { 'is-today': day.isToday }]"
            :title="day.tooltip"
          >
            <span class="day-label">{{ day.label }}</span>
            <span class="day-marker">{{ day.marker }}</span>
          </div>
        </div>
      </div>
    </div>

    <div class="timeline-legend">
      <div class="legend-item">
        <span class="legend-color completed" />
        <span>Feito</span>
      </div>
      <div class="legend-item">
        <span class="legend-color skipped" />
        <span>Pulado</span>
      </div>
      <div class="legend-item">
        <span class="legend-color missed" />
        <span>Não feito</span>
      </div>
      <div class="legend-item">
        <span class="legend-color before" />
        <span>Sem registro</span>
      </div>
    </div>

    <div class="timeline-stats">
      <div class="stat">
        <span class="stat-label">Sequência Atual</span>
        <span class="stat-value">{{ currentStreak }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Melhor Sequência</span>
        <span class="stat-value">{{ longestStreak }}</span>
      </div>
      <div class="stat">
        <span class="stat-label">Taxa de Aderência</span>
        <span class="stat-value">{{ adherenceRate }}%</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue';
import { addDays, dayToDate, deadlineDay } from '~/composables/utils/dayKeys';
import { isWeeklyGoal, mondayOf, timesPerWeek } from '~/composables/utils/habitRule';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

interface Props {
  task?: TaskLike | null;
  tasks?: TaskLike[];
}

type DayStatus = 'completed' | 'skipped' | 'missed' | 'future' | 'before' | 'pending';

const props = withDefaults(defineProps<Props>(), {
  task: null,
  tasks: () => [],
});

const currentPeriodOffset = ref(0);

function toDayKey(input: Date | string | undefined): string {
  if (!input) return '';
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

const todayKey = computed(() => toDayKey(new Date()));

const relatedOccurrences = computed(() => {
  const t = props.task;
  if (!t) return [];
  const rootId = String(t.parentRecurringId || t._id || t.id || '');
  if (!rootId) return [];

  const all = Array.isArray(props.tasks) ? props.tasks : [];
  const matched = all.filter((item) => {
    const id = String(item?._id || item?.id || '');
    const parentId = String(item?.parentRecurringId || '');
    return id === rootId || parentId === rootId;
  });

  if (matched.length === 0 && (t._id || t.id)) {
    return [t];
  }
  return matched;
});

/** Meta semanal: cada feita aparece no dia em que foi feita, e nenhum dia livre vira falha. */
const weekly = computed(() => isWeeklyGoal(props.task?.recurringRule));

const statusByDay = computed(() => {
  const map = new Map<string, DayStatus>();
  for (const occ of relatedOccurrences.value) {
    const key = deadlineDay((weekly.value && occ?.recurringDate) || occ?.deadline || occ?.createdAt);
    if (!key) continue;
    // a pulada também fica concluída no servidor: o que a distingue é o `recurringState`
    const isSkipped = occ?.recurringState === 'skipped';
    const isDone = !isSkipped && (Boolean(occ?.isConcluded) || occ?.status === 'done');

    if (isDone) {
      map.set(key, 'completed');
    } else if (isSkipped && map.get(key) !== 'completed') {
      map.set(key, 'skipped');
    } else if (!map.has(key) && !weekly.value) {
      map.set(key, key < todayKey.value ? 'missed' : 'pending');
    }
  }
  return map;
});

const hasRealHistory = computed(() => {
  for (const status of statusByDay.value.values()) {
    if (status === 'completed' || status === 'skipped' || status === 'missed') {
      return true;
    }
  }
  return false;
});

/** O último dia mostrado: hoje, ou o domingo desta semana na meta semanal, que conta de segunda a domingo. */
function lastDay(): Date {
  const today = startOfDay(new Date());
  return weekly.value ? startOfDay(dayToDate(addDays(mondayOf(toDayKey(today)), 6))) : today;
}

const periodLabel = computed(() => {
  const endDate = lastDay();
  endDate.setDate(endDate.getDate() - currentPeriodOffset.value * 28);
  const startDate = new Date(endDate);
  startDate.setDate(startDate.getDate() - 27);
  return `${startDate.toLocaleDateString('pt-BR')} – ${endDate.toLocaleDateString('pt-BR')}`;
});

const STATUS_META: Record<DayStatus, { text: string; marker: string }> = {
  completed: { text: 'Completado', marker: '✓' },
  skipped: { text: 'Pulado', marker: '⊘' },
  missed: { text: 'Não feito', marker: '×' },
  future: { text: 'Futuro', marker: '·' },
  pending: { text: 'Pendente hoje', marker: '○' },
  before: { text: 'Sem registro', marker: '—' },
};

const weeks = computed(() => {
  const today = startOfDay(new Date());
  const baseDate = lastDay();
  baseDate.setDate(baseDate.getDate() - currentPeriodOffset.value * 28);

  const list = [];
  for (let w = 0; w < 4; w++) {
    const weekStart = new Date(baseDate);
    weekStart.setDate(weekStart.getDate() - 27 + w * 7);

    const days = [];
    let completions = 0;
    let trackedDays = 0;

    for (let d = 0; d < 7; d++) {
      const date = new Date(weekStart);
      date.setDate(date.getDate() + d);
      const id = toDayKey(date);
      const isToday = id === todayKey.value;

      let status: DayStatus;
      if (date > today) {
        status = 'future';
      } else if (statusByDay.value.has(id)) {
        status = statusByDay.value.get(id)!;
      } else {
        status = 'before';
      }

      if (status === 'completed') completions++;
      if (status === 'completed' || status === 'missed' || status === 'skipped') trackedDays++;

      const label = date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '').slice(0, 2);
      const meta = STATUS_META[status];
      days.push({
        id,
        label,
        date,
        isToday,
        status,
        marker: meta.marker,
        tooltip: `${date.toLocaleDateString('pt-BR')} — ${meta.text}`,
      });
    }

    list.push({
      id: `week-${w}`,
      label: `Semana ${w + 1}`,
      days,
      completions,
      trackedDays,
    });
  }
  return list;
});

const taskStore = useTaskStore();
/** Os números da série vêm do servidor, que conhece também as datas que passaram em branco. */
const summary = computed(() => taskStore.getHabitSummary(props.task?.parentRecurringId ?? ''));
const currentStreak = computed(() => summary.value?.currentStreak ?? 0);
const longestStreak = computed(() => summary.value?.longestStreak ?? 0);
const adherenceRate = computed(() => {
  if (summary.value) return summary.value.aderencePercent;
  let done = 0;
  let total = 0;
  for (const status of statusByDay.value.values()) {
    if (status === 'completed') {
      done++;
      total++;
    } else if (status === 'missed') {
      total++;
    }
  }
  return total > 0 ? Math.round((done / total) * 100) : 0;
});

const goToPreviousPeriod = () => {
  currentPeriodOffset.value++;
};

const goToNextPeriod = () => {
  if (currentPeriodOffset.value > 0) {
    currentPeriodOffset.value--;
  }
};
</script>

<style scoped>
.habit-timeline-tab {
  width: 100%;
  height: 100%;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0 4% 0.5rem;
  box-sizing: border-box;
  font-family: 'Irish Grover', cursive;
  color: #3e2723;
  overflow-y: auto;
  overflow-x: hidden;
}

.tab-title {
  margin: 0;
  font-size: 1.95rem;
  line-height: 1.1;
  letter-spacing: 0.02em;
  color: #3a1c08;
  text-shadow: 0 1px 0 rgba(255, 244, 214, 0.75);
}

.timeline-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.btn-period {
  padding: 0.32rem 0.68rem;
  border: 1.5px solid rgba(92, 58, 30, 0.38);
  background: rgba(250, 236, 198, 0.72);
  color: #3a1c08;
  border-radius: 8px;
  font-family: 'Irish Grover', cursive;
  font-size: 0.78rem;
  cursor: pointer;
  transition:
    background 0.15s ease,
    opacity 0.15s ease;
}

.btn-period:hover:not(:disabled) {
  background: linear-gradient(180deg, #914712 0%, #6e3208 100%);
  color: #fdf2d8;
  border-color: #4e2204;
}

.btn-period:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.period-label {
  font-size: 0.86rem;
  color: #4a2810;
  text-align: center;
}

.empty-history-banner {
  padding: 0.45rem 0.75rem;
  border-radius: 8px;
  border: 1px dashed rgba(92, 58, 30, 0.35);
  background: rgba(92, 58, 30, 0.07);
  color: #5c3a1e;
  font-size: 0.8rem;
  font-style: italic;
  text-align: center;
}

.weeks-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.6rem;
}

.week-card {
  background: linear-gradient(180deg, rgba(250, 236, 198, 0.68) 0%, rgba(236, 211, 158, 0.48) 100%);
  border: 1.5px solid rgba(107, 65, 28, 0.3);
  border-radius: 10px;
  padding: 0.6rem 0.65rem;
}

.week-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.45rem;
  padding-bottom: 0.3rem;
  border-bottom: 1px solid rgba(92, 58, 30, 0.18);
}

.week-label {
  font-size: 0.84rem;
  color: #2e1606;
}

.week-completion {
  font-size: 0.78rem;
  color: #6b4423;
}

.days-row {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  gap: 0.22rem;
}

.day-cell {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 0.24rem 0.05rem;
  border: 1px solid rgba(92, 58, 30, 0.22);
  border-radius: 5px;
  font-size: 0.62rem;
  line-height: 1.1;
}

.day-cell.is-today {
  border: 2px solid #914712;
}

.day-cell.completed {
  background: rgba(46, 125, 50, 0.25);
  border-color: #2e7d32;
  color: #1b5e20;
}

.day-cell.skipped {
  background: rgba(217, 119, 6, 0.24);
  border-color: #b45309;
  color: #78350f;
}

.day-cell.missed {
  background: rgba(166, 28, 28, 0.2);
  border-color: #a61c1c;
  color: #7f1d1d;
}

.day-cell.pending {
  background: rgba(248, 228, 168, 0.65);
  border-color: #9c6f28;
  color: #4a2810;
}

.day-cell.before {
  background: rgba(92, 58, 30, 0.06);
  border-style: dashed;
  color: #6b4423;
  opacity: 0.65;
}

.day-cell.future {
  background: rgba(255, 248, 226, 0.35);
  border-color: rgba(92, 58, 30, 0.16);
  color: #8b6a48;
}

.day-label {
  text-transform: capitalize;
}

.day-marker {
  font-size: 0.68rem;
  line-height: 1;
}

.timeline-legend {
  display: flex;
  justify-content: center;
  gap: 0.85rem;
  flex-wrap: wrap;
  padding: 0.5rem 0.65rem;
  background: rgba(250, 236, 198, 0.45);
  border: 1px solid rgba(107, 65, 28, 0.24);
  border-radius: 9px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.78rem;
  color: #3a1c08;
}

.legend-color {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid rgba(92, 58, 30, 0.35);
}

.legend-color.completed {
  background: rgba(46, 125, 50, 0.35);
  border-color: #2e7d32;
}

.legend-color.skipped {
  background: rgba(217, 119, 6, 0.32);
  border-color: #b45309;
}

.legend-color.missed {
  background: rgba(166, 28, 28, 0.28);
  border-color: #a61c1c;
}

.legend-color.before {
  background: rgba(92, 58, 30, 0.08);
  border-style: dashed;
}

.timeline-stats {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.5rem;
  padding: 0.65rem 0.7rem;
  background: linear-gradient(180deg, rgba(250, 236, 198, 0.65) 0%, rgba(236, 211, 158, 0.45) 100%);
  border: 1.5px solid rgba(107, 65, 28, 0.28);
  border-radius: 10px;
}

.stat {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
}

.stat-label {
  font-size: 0.72rem;
  color: #6b4423;
  text-align: center;
}

.stat-value {
  font-size: 0.96rem;
  color: #2e1606;
}

@media (max-width: 480px) {
  .weeks-grid {
    grid-template-columns: 1fr;
  }
}
</style>
