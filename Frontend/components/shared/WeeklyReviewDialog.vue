<template>
  <!-- Revisão da semana: replanejar o que atrasou, datar o que está solto e olhar a semana que vem. A tecla R abre -->
  <v-dialog :model-value="isOpen" max-width="680" scrollable @update:model-value="onToggle">
    <v-card v-if="isOpen" class="wr-card" role="dialog" aria-label="Revisão semanal">
      <div class="wr-head">
        <h2 class="wr-title">📖 Revisão da semana</h2>
        <button type="button" class="wr-close" aria-label="Fechar" @click="close">✕</button>
      </div>

      <div class="wr-body">
        <p class="wr-note">{{ lastLabel }}</p>

        <section class="wr-section" aria-label="Atrasadas">
          <h3>1. Atrasadas</h3>
          <p v-if="!sections.overdue.length" class="wr-empty">Nada atrasado. Bom trabalho.</p>
          <ul v-else class="wr-list">
            <li v-for="risk in sections.overdue" :key="risk.task._id" class="wr-item">
              <span class="wr-name">{{ risk.task.name }}</span>
              <span class="wr-chip">{{ risk.reason }}</span>
              <button type="button" class="wr-btn" @click="moveTo(risk.task, risk.suggestedDay)">
                Replanejar para {{ shortDay(risk.suggestedDay) }}
              </button>
            </li>
          </ul>
        </section>

        <section class="wr-section" aria-label="Sem prazo">
          <h3>2. Sem prazo</h3>
          <p v-if="!sections.undated.length" class="wr-empty">Tudo tem prazo.</p>
          <ul v-else class="wr-list">
            <li v-for="item in sections.undated" :key="item.task._id" class="wr-item">
              <span class="wr-name">{{ item.task.name }}</span>
              <button type="button" class="wr-btn" @click="moveTo(item.task, item.suggestedDay)">
                Datar para {{ shortDay(item.suggestedDay) }}
              </button>
            </li>
          </ul>
          <p v-if="sections.undatedHidden" class="wr-empty">
            e mais {{ sections.undatedHidden }} sem prazo.
          </p>
        </section>

        <section class="wr-section" aria-label="Próxima semana">
          <h3>3. Próxima semana</h3>
          <p v-if="!sections.nextWeek.length" class="wr-empty">Nada vence nos próximos 7 dias.</p>
          <ul v-else class="wr-list">
            <li v-for="item in sections.nextWeek" :key="item.task._id" class="wr-item">
              <span class="wr-name">{{ item.task.name }}</span>
              <span class="wr-chip">{{ shortDay(item.day) }}</span>
            </li>
          </ul>
        </section>
      </div>

      <div class="wr-actions">
        <button type="button" class="wr-btn" @click="close">Fechar</button>
        <button type="button" class="wr-btn wr-btn--main" :disabled="saving" @click="finish">
          Concluir revisão
        </button>
      </div>
    </v-card>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useTaskStore } from '~/stores/task';
import { useSettings } from '~/composables/useSettings';
import { notify } from '~/composables/ui/useNotice';
import { getUserId } from '~/composables/utils/userId';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { todayKey } from '~/composables/utils/quickAddParser';
import { reviewSections } from '~/composables/utils/weeklyReview';
import {
  closeWeeklyReview,
  handleWeeklyReviewShortcut,
  useWeeklyReviewDialog,
} from '~/composables/ui/useWeeklyReviewDialog';

const taskStore = useTaskStore();
const { effective, ensureSettings, updateSettings } = useSettings();
const { isOpen } = useWeeklyReviewDialog();

const now = ref(todayKey());
const saving = ref(false);
const sections = computed(() =>
  reviewSections(taskStore.tasks as any[], now.value, effective.value.dailyCapacityMinutes),
);
const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

const lastLabel = computed(() => {
  const last = effective.value.lastWeeklyReviewAt;
  const date = last ? new Date(last) : null;
  return date && !Number.isNaN(date.getTime())
    ? `Última revisão: ${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}.`
    : 'Você ainda não fez a revisão da semana.';
});

watch(isOpen, (open) => {
  if (!open) return;
  now.value = todayKey();
  void taskStore.loadTasks();
  void ensureSettings();
});

const close = () => closeWeeklyReview();
const onToggle = (open: boolean) => {
  if (!open) close();
};

async function moveTo(task: any, day: string) {
  const saved = await taskStore.updateTask(task._id, { deadline: dayToDeadline(day) } as any);
  notify(
    saved ? `“${task.name}” ficou para ${shortDay(day)}.` : 'Não foi possível mudar o prazo da tarefa.',
    saved ? 'success' : 'error',
  );
}

async function finish() {
  saving.value = true;
  try {
    await updateSettings(getUserId(), { lastWeeklyReviewAt: new Date().toISOString() });
    notify('Revisão da semana feita.', 'success');
    close();
  } catch {
    notify('Não foi possível registrar a revisão.', 'error');
  } finally {
    saving.value = false;
  }
}

onMounted(() => window.addEventListener('keydown', handleWeeklyReviewShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleWeeklyReviewShortcut));
</script>

<style scoped>
.wr-card {
  background: hsl(38, 45%, 92%);
  color: #3d2814;
}

.wr-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0.8rem 1rem;
  border-bottom: 2px solid hsl(30, 40%, 70%);
}

.wr-title {
  margin: 0;
  font-family: var(--font-guild-title, serif);
  font-size: 1.15rem;
}

.wr-close {
  border: 0;
  background: transparent;
  font-size: 1.1rem;
  cursor: pointer;
  color: inherit;
}

.wr-body {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1rem;
  overflow-y: auto;
}

.wr-section h3 {
  margin: 0 0 0.35rem;
  font-size: 0.95rem;
  font-family: var(--font-guild-title, serif);
}

.wr-note,
.wr-empty {
  margin: 0;
  font-size: 0.82rem;
  color: hsl(30, 30%, 38%);
}

.wr-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
}

.wr-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  padding: 0.35rem 0.5rem;
  border-radius: 8px;
  background: hsl(38, 60%, 96%);
  border: 1px solid hsl(30, 40%, 75%);
}

.wr-name {
  flex: 1 1 12rem;
  font-weight: 600;
}

.wr-chip {
  padding: 0.05rem 0.5rem;
  border-radius: 999px;
  background: hsl(38, 60%, 82%);
  border: 1px solid hsl(30, 45%, 55%);
  font-size: 0.75rem;
}

.wr-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  padding: 0.8rem 1rem;
  border-top: 2px solid hsl(30, 40%, 70%);
}

.wr-btn {
  height: 32px;
  padding: 0 0.8rem;
  border-radius: 8px;
  border: 1px solid hsl(30, 45%, 40%);
  background: hsl(38, 50%, 85%);
  color: inherit;
  cursor: pointer;
  font-size: 0.82rem;
}

.wr-btn--main {
  background: linear-gradient(180deg, hsl(24, 35%, 26%), hsl(20, 40%, 16%));
  color: hsl(38, 65%, 86%);
}

.wr-btn:disabled {
  opacity: 0.5;
  cursor: default;
}
</style>
