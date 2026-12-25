<template>
  <div class="habit-stats-tab">
    <h1 class="tab-title text-center py-1">📊 Estatísticas</h1>

    <div class="stats-grid">
      <div class="stat-card" :class="{ 'is-hot': currentStreak > 0 }">
        <span class="stat-label">🔥 Sequência Atual</span>
        <span class="stat-value">{{ currentStreak }}</span>
        <span class="stat-sub">{{ streakText(currentStreak) }}</span>
      </div>

      <div class="stat-card">
        <span class="stat-label">⭐ Melhor Sequência</span>
        <span class="stat-value">{{ longestStreak }}</span>
        <span class="stat-sub">recorde pessoal</span>
      </div>

      <div class="stat-card">
        <span class="stat-label">📈 Aderência</span>
        <span class="stat-value">{{ adherenceRate }}%</span>
        <div class="adherence-bar">
          <div class="adherence-fill" :style="{ width: `${adherenceRate}%` }" />
        </div>
      </div>

      <div class="stat-card">
        <span class="stat-label">✓ Concluídos</span>
        <span class="stat-value">{{ totalCompletions }}</span>
        <span class="stat-sub">{{ totalCompletions === 1 ? 'vez' : 'vezes' }}</span>
      </div>

      <div class="stat-card">
        <span class="stat-label">⊘ Pulados</span>
        <span class="stat-value">{{ totalSkips }}</span>
        <span class="stat-sub">{{ totalSkips === 1 ? 'vez' : 'vezes' }}</span>
      </div>

      <div class="stat-card">
        <span class="stat-label">📅 Registros</span>
        <span class="stat-value">{{ activeDays }}</span>
        <span class="stat-sub">feitos e pulados</span>
      </div>
    </div>

    <section class="trend-section">
      <h2 class="section-title">Tendência (Últimas 4 semanas)</h2>
      <div v-if="hasTrendData" class="trend-chart">
        <div v-for="week in trendWeeks" :key="week.label" class="trend-bar-group">
          <span class="trend-pct">{{ week.percent }}%</span>
          <div class="trend-track">
            <div class="trend-bar" :style="{ height: `${week.percent}%` }" />
          </div>
          <span class="trend-label">{{ week.label }}</span>
        </div>
      </div>
      <p v-else class="empty-note">
        Sem registros ainda — conclua dias deste hábito para acompanhar a evolução real.
      </p>
    </section>

    <section class="summary-section">
      <h2 class="section-title">Resumo</h2>
      <p class="summary-text">{{ summaryMessage }}</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { dayToDate, deadlineDay } from '~/composables/utils/dayKeys';
import { isWeeklyGoal, timesPerWeek } from '~/composables/utils/habitRule';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

interface Props {
  task?: TaskLike | null;
  tasks?: TaskLike[];
}

const props = withDefaults(defineProps<Props>(), {
  task: null,
  tasks: () => [],
});

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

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

const counts = computed(() => {
  let completed = 0;
  let skipped = 0;
  let missed = 0;
  const today = startOfDay(new Date());

  for (const occ of relatedOccurrences.value) {
    // a pulada também fica concluída no servidor: o que a distingue é o `recurringState`
    const isSkipped = occ?.recurringState === 'skipped';
    const isDone = !isSkipped && (Boolean(occ?.isConcluded) || occ?.status === 'done');
    if (isDone) {
      completed++;
    } else if (isSkipped) {
      skipped++;
    } else if (occ?.deadline) {
      const due = startOfDay(new Date(occ.deadline));
      if (!Number.isNaN(due.getTime()) && due < today) {
        missed++;
      }
    }
  }
  return { completed, skipped, missed };
});

const taskStore = useTaskStore();
/** Os números da série vêm do servidor, que conhece também as datas que passaram em branco. */
const summary = computed(() => taskStore.getHabitSummary(props.task?.parentRecurringId ?? ''));
const currentStreak = computed(() => summary.value?.currentStreak ?? 0);
const longestStreak = computed(() => summary.value?.longestStreak ?? 0);
const totalCompletions = computed(() => summary.value?.completedCount ?? counts.value.completed);
const totalSkips = computed(() => summary.value?.skippedCount ?? counts.value.skipped);
const activeDays = computed(() => totalCompletions.value + totalSkips.value);

const adherenceRate = computed(() => {
  if (summary.value) return summary.value.aderencePercent;
  const tracked = totalCompletions.value + counts.value.missed;
  if (tracked <= 0) return 0;
  return Math.min(100, Math.round((totalCompletions.value / tracked) * 100));
});

const weekly = computed(() => isWeeklyGoal(props.task?.recurringRule));
const streakText = (n: number) =>
  weekly.value
    ? n === 1
      ? 'semana na meta'
      : 'semanas na meta'
    : n === 1
      ? 'vez seguida'
      : 'vezes seguidas';

const trendWeeks = computed(() => {
  const today = startOfDay(new Date());
  const weeks = [];
  for (let w = 0; w < 4; w++) {
    const start = new Date(today);
    start.setDate(start.getDate() - 27 + w * 7);
    const end = new Date(start);
    end.setDate(end.getDate() + 6);

    let done = 0;
    let total = 0;
    for (const occ of relatedOccurrences.value) {
      // na meta semanal, a feita vale no dia em que foi feita
      const raw = (weekly.value && occ?.recurringDate) || occ?.deadline || occ?.createdAt;
      const day = deadlineDay(raw);
      if (!day) continue;
      const d = startOfDay(dayToDate(day));
      if (d < start || d > end) continue;
      const isDone =
        occ?.recurringState === 'completed' || Boolean(occ?.isConcluded) || occ?.status === 'done';
      const isSkipped = occ?.recurringState === 'skipped';
      if (isDone) {
        done++;
        total++;
      } else if (!isSkipped && d < today && !weekly.value) {
        total++;
      }
    }
    if (weekly.value && total > 0) total = Math.max(done, timesPerWeek(props.task?.recurringRule));
    weeks.push({
      label: `Sem ${w + 1}`,
      done,
      total,
      percent: total > 0 ? Math.round((done / total) * 100) : 0,
    });
  }
  return weeks;
});

const hasTrendData = computed(() => trendWeeks.value.some((w) => w.total > 0));

const times = (n: number) => `${n} ${n === 1 ? 'vez' : 'vezes'}`;
const inARow = (n: number) => (weekly.value ? `${n} ${streakText(n)}` : `${times(n)} em sequência`);
const summaryMessage = computed(() => {
  if (totalCompletions.value === 0 && totalSkips.value === 0) {
    return 'Este hábito está pronto para começar. Conclua a primeira vez para iniciar sua sequência!';
  }
  if (currentStreak.value === 0) {
    return `Você já concluiu ${times(totalCompletions.value)}, com ${adherenceRate.value}% de aderência. Retome para reacender a sequência!`;
  }
  return `Você está com ${inARow(currentStreak.value)} (recorde: ${longestStreak.value}), com ${adherenceRate.value}% de aderência.`;
});
</script>

<style scoped>
.habit-stats-tab {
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

.stats-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.55rem;
}

.stat-card {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.65rem 0.8rem;
  border-radius: 10px;
  border: 1.5px solid rgba(107, 65, 28, 0.3);
  background: linear-gradient(180deg, rgba(250, 236, 198, 0.72) 0%, rgba(236, 211, 158, 0.52) 100%);
  box-shadow: inset 0 1px 0 rgba(255, 248, 226, 0.6);
}

.stat-card.is-hot {
  border-color: #914712;
  background: linear-gradient(180deg, rgba(253, 224, 168, 0.82) 0%, rgba(242, 198, 128, 0.65) 100%);
}

.stat-label {
  font-size: 0.76rem;
  color: #6b4423;
}

.stat-value {
  font-size: 1.5rem;
  line-height: 1.1;
  color: #2e1606;
}

.stat-sub {
  font-size: 0.7rem;
  color: #6b4423;
}

.adherence-bar {
  margin-top: 0.25rem;
  height: 7px;
  border-radius: 999px;
  background: rgba(92, 58, 30, 0.18);
  overflow: hidden;
}

.adherence-fill {
  height: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, #b86b1b, #7c3f09);
  transition: width 300ms ease;
}

.trend-section,
.summary-section {
  padding: 0.7rem 0.9rem;
  border-radius: 10px;
  border: 1.5px solid rgba(107, 65, 28, 0.28);
  background: rgba(250, 236, 198, 0.56);
}

.section-title {
  margin: 0 0 0.45rem;
  font-size: 0.92rem;
  color: #3a1c08;
}

.trend-chart {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.65rem;
  height: 92px;
  align-items: end;
}

.trend-bar-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 3px;
  height: 100%;
}

.trend-pct {
  font-size: 0.7rem;
  color: #4a2810;
}

.trend-track {
  flex: 1;
  width: 100%;
  max-width: 36px;
  display: flex;
  align-items: flex-end;
  border-radius: 6px;
  background: rgba(92, 58, 30, 0.12);
  overflow: hidden;
}

.trend-bar {
  width: 100%;
  background: linear-gradient(180deg, #b86b1b, #7c3f09);
  border-radius: 6px 6px 0 0;
  transition: height 300ms ease;
}

.trend-label {
  font-size: 0.72rem;
  color: #6b4423;
}

.empty-note {
  margin: 0;
  font-size: 0.8rem;
  font-style: italic;
  color: #5c3a1e;
  text-align: center;
}

.summary-text {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.4;
  color: #3a1c08;
}
</style>
