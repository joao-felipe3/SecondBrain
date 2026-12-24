<template>
  <!-- Revisão da semana, em passos: o que foi feito, o ritmo dos projetos, o que atrasou, o que está solto e a semana que
       vem. A tecla R abre -->
  <v-dialog
    :model-value="isOpen"
    max-width="900"
    content-class="weekly-review-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="onToggle"
  >
    <div v-if="isOpen" class="wr-scroll" role="dialog" aria-label="Revisão semanal">
      <ScrollPanel title="Revisão da Semana" :subtitle="rangeLabel" @close="close">
        <nav class="wr-steps" aria-label="Passos da revisão">
          <button
            v-for="(item, index) in STEPS"
            :key="item.id"
            type="button"
            class="wr-step"
            :class="{ 'is-current': step === item.id, 'is-done': index < stepIndex }"
            :aria-current="step === item.id ? 'step' : undefined"
            :aria-label="item.label"
            @click="step = item.id"
          >
            <span class="wr-step-seal" aria-hidden="true">{{ index + 1 }}</span>
            <span class="wr-step-label">{{ item.short }}</span>
          </button>
        </nav>

        <p class="wr-note">{{ lastLabel }}</p>

        <!-- 1. o que foi feito -->
        <section v-if="step === 'retro'" class="wr-section" aria-label="Retrospectiva">
          <h3>1. Retrospectiva da semana</h3>
          <p v-if="loading && !summary" class="wr-empty">Juntando o que você fez…</p>
          <p v-else-if="failed || !summary" class="wr-empty">
            Não foi possível carregar a retrospectiva agora. Os outros passos funcionam normalmente.
          </p>
          <template v-else>
            <ul class="wr-stats" aria-label="Resumo">
              <li>
                <strong>{{ retro.completedCount }}</strong>
                <span>{{ retro.completedCount === 1 ? 'tarefa feita' : 'tarefas feitas' }}</span>
              </li>
              <li>
                <strong>{{ retro.pomodoros }}</strong>
                <span>{{ retro.pomodoros === 1 ? 'pomodoro' : 'pomodoros' }}</span>
              </li>
              <li>
                <strong>{{ formatMinutes(retro.focusMinutes) }}</strong>
                <span>de foco</span>
              </li>
              <li>
                <strong>{{ retro.activeDays }}/7</strong>
                <span>dias com foco</span>
              </li>
            </ul>

            <div class="wr-bars" role="img" :aria-label="barsLabel">
              <div v-for="(day, index) in retro.days" :key="day.day" class="wr-bar">
                <span class="wr-bar-value">{{
                  day.focusMinutes ? formatMinutes(day.focusMinutes) : ''
                }}</span>
                <span class="wr-bar-track">
                  <span class="wr-bar-fill" :style="{ height: `${heights[index]}%` }"></span>
                </span>
                <span class="wr-bar-day">{{ weekdayLabel(day.day) }}</span>
              </div>
            </div>
            <p v-if="retro.bestDay" class="wr-hint">
              Melhor dia: {{ weekdayLabel(retro.bestDay.day) }}, {{ shortDay(retro.bestDay.day) }} ({{
                formatMinutes(retro.bestDay.focusMinutes)
              }}).
              <template v-if="retro.interrupted">
                {{ retro.interrupted }}
                {{ retro.interrupted === 1 ? 'foco foi interrompido' : 'focos foram interrompidos' }}.
              </template>
            </p>
            <p v-else class="wr-hint">Nenhum foco registrado nesta semana.</p>

            <h4 v-if="retro.byProject.length" class="wr-sub">Por projeto</h4>
            <ul v-if="retro.byProject.length" class="wr-list">
              <li v-for="project in retro.byProject" :key="project.projectId ?? 'none'" class="wr-item">
                <span
                  class="wr-dot"
                  :style="{ background: project.color || '#8e1408' }"
                  aria-hidden="true"
                ></span>
                <span class="wr-name">{{ project.name }}</span>
                <span class="wr-chip">{{ formatMinutes(project.focusMinutes) }}</span>
                <span v-if="project.tasksDone" class="wr-chip">
                  {{ project.tasksDone }} {{ project.tasksDone === 1 ? 'tarefa' : 'tarefas' }}
                </span>
              </li>
            </ul>

            <h4 v-if="retro.completed.length" class="wr-sub">Concluídas</h4>
            <ul v-if="retro.completed.length" class="wr-done">
              <li v-for="item in retro.completed.slice(0, DONE_SHOWN)" :key="item.id">
                <span class="wr-chip">{{ shortDay(item.day) }}</span> {{ item.name }}
              </li>
            </ul>
            <p v-if="retro.completed.length > DONE_SHOWN" class="wr-hint">
              e mais {{ retro.completed.length - DONE_SHOWN }}.
            </p>
          </template>
        </section>

        <!-- 2. metas e ritmo dos projetos -->
        <section v-else-if="step === 'rhythm'" class="wr-section" aria-label="Metas e ritmo">
          <h3>2. Metas e ritmo dos projetos</h3>
          <CyclePlanReview @open="openPlan" />
          <p v-if="loading && !summary" class="wr-empty">Medindo o ritmo…</p>
          <p v-else-if="failed || !summary" class="wr-empty">
            Não foi possível carregar o ritmo dos projetos agora.
          </p>
          <p v-else-if="!summary.projects.length" class="wr-empty">
            Nenhum projeto com meta para medir.
          </p>
          <ul v-else class="wr-projects">
            <li v-for="project in summary.projects" :key="project.projectId" class="wr-project">
              <div class="wr-project-head">
                <span
                  class="wr-dot"
                  :style="{ background: project.color || '#8e1408' }"
                  aria-hidden="true"
                ></span>
                <span class="wr-name">{{ project.name }}</span>
                <span class="wr-chip" :class="`wr-chip--${project.status}`">{{
                  PACE_LABEL[project.status]
                }}</span>
              </div>
              <div v-if="project.weeklyPlanned > 0" class="wr-goal">
                <span class="wr-goal-track" aria-hidden="true">
                  <span
                    class="wr-goal-fill"
                    :style="{ width: `${goalPercent(project.goalProgress)}%` }"
                  ></span>
                </span>
                <span class="wr-goal-text">
                  {{ formatHours(project.hoursThisWeek) }} de {{ formatHours(project.weeklyPlanned) }} da
                  meta semanal
                </span>
              </div>
              <p class="wr-project-line">
                Faltam {{ formatHours(project.remainingHours) }}
                <template v-if="project.deadline">
                  · prazo {{ shortFullDay(project.deadline) }}</template
                >
                <template v-if="project.weeklyActual !== null">
                  · ritmo das últimas semanas: {{ formatHours(project.weeklyActual) }}/semana
                </template>
              </p>
              <p class="wr-advice">{{ project.advice }}</p>
              <ProjectObserver :project-id="project.projectId" />
              <button
                type="button"
                class="wr-review-plan"
                data-testid="wr-review-plan"
                @click="reviewingProject = project.projectId"
              >
                🧭 Revisar plano
              </button>
            </li>
          </ul>
          <PlanReviewDialog
            v-if="reviewingProject"
            :project-id="reviewingProject"
            :model-value="true"
            @update:model-value="reviewingProject = ''"
          />
        </section>

        <!-- 3. atrasadas -->
        <section v-else-if="step === 'overdue'" class="wr-section" aria-label="Atrasadas">
          <h3>3. Atrasadas</h3>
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

        <!-- 4. sem prazo -->
        <section v-else-if="step === 'undated'" class="wr-section" aria-label="Sem prazo">
          <h3>4. Sem prazo</h3>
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

        <!-- 5. a estante do "Encerrar o dia": o guardado volta aqui, nunca antes -->
        <section v-else-if="step === 'shelf'" class="wr-section" aria-label="Estante">
          <h3>5. Estante</h3>
          <p v-if="shelf.loading.value && !shelf.items.value.length" class="wr-empty">
            Olhando a estante…
          </p>
          <p v-else-if="shelf.failed.value" class="wr-empty">Não foi possível abrir a estante agora.</p>
          <p v-else-if="!shelf.items.value.length" class="wr-empty">
            Nada guardado. A estante está vazia.
          </p>
          <template v-else>
            <p class="wr-hint">
              Guardado no “Encerrar o dia”, sem aviso até agora. Decida: trazer de volta ou arquivar.
            </p>
            <ul class="wr-list">
              <li v-for="item in shelf.items.value" :key="item.id" class="wr-item">
                <span class="wr-name">{{ item.name }}</span>
                <span v-if="item.shelvedDay" class="wr-chip">desde {{ shortDay(item.shelvedDay) }}</span>
                <button type="button" class="wr-btn" @click="bringBack(item)">Trazer de volta</button>
                <button type="button" class="wr-link" @click="archiveShelved(item)">Arquivar</button>
              </li>
            </ul>
          </template>
          <button type="button" class="wr-link wr-archive" @click="openTaskArchive">
            Arquivadas e lixeira
          </button>
        </section>

        <!-- 6. a semana que vem -->
        <section v-else class="wr-section" aria-label="Próxima semana">
          <h3>6. Próxima semana</h3>
          <p v-if="!sections.nextWeek.length" class="wr-empty">Nada vence nos próximos 7 dias.</p>
          <ul v-else class="wr-list">
            <li v-for="item in sections.nextWeek" :key="item.task._id" class="wr-item">
              <span class="wr-name">{{ item.task.name }}</span>
              <span class="wr-chip">{{ shortDay(item.day) }}</span>
            </li>
          </ul>
        </section>

        <template #footer>
          <div class="wr-actions">
            <button type="button" class="wr-link" :disabled="stepIndex === 0" @click="go(-1)">
              Anterior
            </button>
            <button v-if="!isLast" type="button" class="wr-btn wr-btn--main" @click="go(1)">
              Próximo
            </button>
            <button v-else type="button" class="wr-btn wr-btn--main" :disabled="saving" @click="finish">
              Concluir revisão
            </button>
          </div>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import PlanReviewDialog from '~/features/projects/components/dialogs/PlanReviewDialog.vue';
import ProjectObserver from '~/features/planning/components/ProjectObserver.vue';
import CyclePlanReview from '~/features/mirror/components/CyclePlanReview.vue';
import { cyclePlanRequested } from '~/composables/useCyclePlan';
import { useWeeklyReviewSummary } from '~/composables/useWeeklyReviewSummary';
import { useShelf, type ShelfItem } from '~/composables/useShelf';
import {
  PACE_LABEL,
  barHeights,
  formatHours,
  formatMinutes,
  goalPercent,
  shortDay,
  weekdayLabel,
  type Retrospective,
} from '~/composables/utils/weeklyReviewSummary';
import { useTaskStore } from '~/stores/task';
import { useSettings } from '~/composables/useSettings';
import { notify } from '~/composables/ui/useNotice';
import { openTaskArchive } from '~/composables/useTaskArchive';
import { getUserId } from '~/composables/utils/userId';
import { dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
import { reviewSections } from '~/composables/utils/weeklyReview';
import {
  closeWeeklyReview,
  handleWeeklyReviewShortcut,
  useWeeklyReviewDialog,
} from '~/composables/ui/useWeeklyReviewDialog';

const taskStore = useTaskStore();
const router = useRouter() as ReturnType<typeof useRouter> | undefined;
const { effective, ensureSettings, updateSettings } = useSettings();
const { isOpen } = useWeeklyReviewDialog();

const now = ref(todayKey());
const reviewingProject = ref('');
const saving = ref(false);
const sections = computed(() =>
  reviewSections(taskStore.tasks as any[], now.value, effective.value.dailyCapacityMinutes),
);

const STEPS = [
  { id: 'retro', label: 'Retrospectiva', short: 'Semana' },
  { id: 'rhythm', label: 'Metas e ritmo', short: 'Ritmo' },
  { id: 'overdue', label: 'Atrasadas', short: 'Atrasadas' },
  { id: 'undated', label: 'Sem prazo', short: 'Sem prazo' },
  { id: 'shelf', label: 'Estante', short: 'Estante' },
  { id: 'next', label: 'Próxima semana', short: 'Próxima' },
] as const;
type StepId = (typeof STEPS)[number]['id'];
const DONE_SHOWN = 8;

const step = ref<StepId>('retro');
const stepIndex = computed(() => STEPS.findIndex((item) => item.id === step.value));
const isLast = computed(() => stepIndex.value === STEPS.length - 1);
const go = (delta: number) => {
  const next = STEPS[Math.min(STEPS.length - 1, Math.max(0, stepIndex.value + delta))]!;
  step.value = next.id;
};

const { summary, loading, failed } = useWeeklyReviewSummary(isOpen, now);

const shelf = useShelf();
watch(isOpen, (open) => {
  if (open) void shelf.load();
});
async function bringBack(item: ShelfItem) {
  const ok = await shelf.bringBack(item.id);
  if (ok) void taskStore.loadTasks(true);
  notify(
    ok ? `“${item.name}” voltou para o jogo.` : 'Não foi possível trazer de volta.',
    ok ? 'success' : 'error',
  );
}
async function archiveShelved(item: ShelfItem) {
  const ok = await shelf.archive(item.id);
  notify(ok ? `“${item.name}” foi arquivada.` : 'Não foi possível arquivar.', ok ? 'success' : 'error');
}
const emptyRetro: Retrospective = {
  from: '',
  to: '',
  days: [],
  completedCount: 0,
  completed: [],
  focusMinutes: 0,
  pomodoros: 0,
  interrupted: 0,
  activeDays: 0,
  bestDay: null,
  byProject: [],
};
const retro = computed<Retrospective>(() => summary.value?.retrospective ?? emptyRetro);
const heights = computed(() => barHeights(retro.value.days));
const barsLabel = computed(
  () =>
    `Foco por dia: ${retro.value.days.map((d) => `${weekdayLabel(d.day)} ${formatMinutes(d.focusMinutes)}`).join(', ')}`,
);
const rangeLabel = computed(() =>
  retro.value.from ? `${shortDay(retro.value.from)} a ${shortDay(retro.value.to)}` : 'os últimos 7 dias',
);
/** Prazo do projeto (ISO) como dd/mm/aaaa. */
const shortFullDay = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}/${d.getUTCFullYear()}`;
};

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
  step.value = 'retro';
  void taskStore.loadTasks();
  void ensureSettings();
});

const close = () => closeWeeklyReview();
/** O plano mora na gaveta do Gabinete do Dia. */
function openPlan() {
  close();
  cyclePlanRequested.value = true;
  void router?.push('/day');
}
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

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.weekly-review-dialog-content {
  height: min(92vh, 900px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.wr-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  --seal-red: #8e1408;
  font-family: 'IM Fell English', Georgia, serif;
  color: var(--ink);
}

/* os passos: cinco selos numerados, o atual em vermelho vivo e os já vistos mais claros */
.wr-steps {
  display: flex;
  justify-content: space-between;
  gap: 0.3rem;
  margin-bottom: 0.7rem;
}

.wr-step {
  display: flex;
  flex: 1 1 0;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
  min-width: 0;
  padding: 0;
  border: 0;
  background: none;
  color: var(--ink-soft);
  font: inherit;
  cursor: pointer;
}

.wr-step-seal {
  display: grid;
  place-items: center;
  width: 2.1rem;
  height: 2.1rem;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 36% 30%, #b99b6a, #8a6a3a 60%, #4d3515);
  box-shadow:
    inset 0 0 0 2px rgba(60, 30, 5, 0.4),
    0 2px 4px rgba(40, 12, 4, 0.45);
  font-size: 1.1rem;
  color: #f6e4bd;
}

.wr-step.is-done .wr-step-seal {
  background: radial-gradient(circle at 36% 30%, #7fa468, #4f7a3a 60%, #27441a);
}

.wr-step.is-current .wr-step-seal {
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
  transform: scale(1.12);
}

.wr-step-label {
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1rem;
  line-height: 1.1;
  text-align: center;
}

.wr-step.is-current .wr-step-label {
  font-weight: 700;
  color: var(--seal-red);
}

.wr-note,
.wr-hint {
  margin: 0 0 0.5rem;
  font-size: 1.2rem;
  font-style: italic;
  color: var(--ink-soft);
}

.wr-section h3 {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 0.5rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.6rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.wr-section h3::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, var(--ink-soft), transparent);
}

.wr-sub {
  margin: 0.8rem 0 0.4rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.3rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.wr-empty {
  margin: 0.4rem 0;
  font-size: 1.3rem;
  font-style: italic;
  color: var(--ink-soft);
}

/* números grandes da semana */
.wr-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.6rem;
  margin: 0 0 0.8rem;
  padding: 0;
  list-style: none;
}

.wr-stats li {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 0.5rem 0.3rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  text-align: center;
}

.wr-stats strong {
  font-family: var(--font-guild-title, serif);
  font-size: 1.7rem;
  line-height: 1.1;
}

.wr-stats span {
  font-size: 1.05rem;
  color: var(--ink-soft);
}

/* o foco de cada dia, em barras de tinta */
.wr-bars {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.4rem;
  align-items: end;
  margin: 0 0 0.4rem;
}

.wr-bar {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.2rem;
}

.wr-bar-value {
  min-height: 1.1rem;
  font-size: 0.95rem;
  color: var(--ink-soft);
}

.wr-bar-track {
  display: flex;
  align-items: flex-end;
  width: 100%;
  height: 90px;
  border-bottom: 2px solid var(--ink-soft);
}

.wr-bar-fill {
  display: block;
  width: 70%;
  min-height: 2px;
  margin: 0 auto;
  border-radius: 3px 3px 0 0;
  background: linear-gradient(180deg, #b8431f, #8e1408);
}

.wr-bar-day {
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.05rem;
  text-transform: uppercase;
}

.wr-list,
.wr-done,
.wr-projects {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.wr-done {
  gap: 0.25rem;
  font-size: 1.2rem;
}

.wr-item,
.wr-project {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.5rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.wr-project {
  flex-direction: column;
  align-items: stretch;
}

.wr-project-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.wr-review-plan {
  align-self: flex-start;
  background: none;
  border: 0;
  padding: 0;
  cursor: pointer;
  font: inherit;
  font-size: 0.82rem;
  text-decoration: underline;
  color: inherit;
}

.wr-dot {
  flex: none;
  width: 0.9rem;
  height: 0.9rem;
  border: 1.5px solid rgba(36, 16, 2, 0.6);
  border-radius: 50%;
}

.wr-name {
  flex: 1 1 12rem;
  font-size: 1.35rem;
  line-height: 1.2;
}

.wr-chip {
  padding: 0.05rem 0.6rem;
  border: 1.5px solid rgba(36, 16, 2, 0.45);
  border-radius: 999px;
  background: rgba(214, 178, 110, 0.4);
  font-size: 1.05rem;
  color: var(--ink-soft);
}

.wr-chip--on_track {
  border-color: rgba(60, 110, 40, 0.7);
  background: rgba(120, 170, 90, 0.3);
}

.wr-chip--tight {
  border-color: rgba(160, 100, 10, 0.7);
  background: rgba(220, 160, 50, 0.3);
}

.wr-chip--late {
  border-color: rgba(142, 20, 8, 0.65);
  background: rgba(190, 70, 50, 0.22);
  color: #6c0f06;
}

.wr-goal {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.wr-goal-track {
  display: block;
  height: 10px;
  border: 1px solid rgba(36, 16, 2, 0.4);
  border-radius: 999px;
  background: rgba(36, 16, 2, 0.12);
  overflow: hidden;
}

.wr-goal-fill {
  display: block;
  height: 100%;
  background: linear-gradient(180deg, #b8431f, #8e1408);
}

.wr-goal-text,
.wr-project-line {
  margin: 0;
  font-size: 1.15rem;
  color: var(--ink-soft);
}

.wr-advice {
  margin: 0;
  font-size: 1.25rem;
  font-style: italic;
}

.wr-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1.6rem;
}

/* botão: faixa vermelha de pontas recortadas, como o "Novo projeto" */
.wr-btn {
  padding: 0.3rem 1.2rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.2rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.wr-btn:hover:not(:disabled) {
  filter: brightness(1.15);
}

.wr-btn:disabled {
  opacity: 0.6;
  cursor: default;
}

.wr-btn--main {
  padding: 0.5rem 1.8rem;
  font-size: 1.4rem;
}

.wr-link {
  border: 0;
  background: none;
  font: inherit;
  font-size: 1.3rem;
  color: var(--ink-soft);
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.wr-archive {
  margin-top: 0.8rem;
}

.wr-link:hover:not(:disabled) {
  color: var(--seal-red);
}

.wr-link:disabled {
  opacity: 0.4;
  cursor: default;
}

@media (max-width: 600px) {
  .wr-stats {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .wr-step-label {
    font-size: 0.85rem;
  }

  .wr-btn,
  .wr-link {
    min-height: 44px;
  }
}
</style>
