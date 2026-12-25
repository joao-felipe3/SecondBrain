<template>
  <!-- Revisão da semana, em passos: o que foi feito, o ritmo dos projetos, a Descarga, os prazos, o que espera alguém, o que
       ficou para um dia e as prioridades da semana que vem. A tecla R abre -->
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
            v-for="(item, index) in steps"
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
          <button type="button" class="wr-link wr-archive" @click="openEvolution('month')">
            Ver o resumo do mês
          </button>
        </section>

        <!-- 2. metas e ritmo dos projetos -->
        <section v-else-if="step === 'rhythm'" class="wr-section" aria-label="Metas e ritmo">
          <h3>2. Metas e ritmo dos projetos</h3>
          <CyclePlanReview @open="openEvolution('rhythm')" />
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

        <!-- a Descarga: cada pensamento ganha um destino -->
        <section v-else-if="step === 'inbox'" class="wr-section" aria-label="Descarga">
          <h3>{{ stepIndex + 1 }}. Esvaziar a Descarga</h3>
          <p v-if="inbox.items.value.length" class="wr-hint">Um destino para cada pensamento solto.</p>
          <BrainDumpInbox paper />
        </section>

        <!-- o que venceu e o que está solto -->
        <section v-else-if="step === 'dates'" class="wr-section" aria-label="Prazos">
          <h3>{{ stepIndex + 1 }}. Prazos</h3>
          <h4 class="wr-sub">Atrasadas</h4>
          <p v-if="!sections.overdue.length" class="wr-empty">Nada atrasado. Bom trabalho.</p>
          <ul v-else class="wr-list" aria-label="Atrasadas">
            <li v-for="risk in sections.overdue" :key="risk.task._id" class="wr-item">
              <span class="wr-name">{{ risk.task.name }}</span>
              <span class="wr-chip">{{ risk.reason }}</span>
              <button type="button" class="wr-btn" @click="moveTo(risk.task, risk.suggestedDay)">
                Replanejar para {{ shortDay(risk.suggestedDay) }}
              </button>
            </li>
          </ul>
          <h4 class="wr-sub">Sem prazo</h4>
          <p v-if="!sections.undated.length" class="wr-empty">Tudo tem prazo.</p>
          <ul v-else class="wr-list" aria-label="Sem prazo">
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
          <template v-if="dueSoon.length">
            <h4 class="wr-sub">Vencimentos até {{ shortDay(dueLimit) }}</h4>
            <ul class="wr-list" aria-label="Vencimentos">
              <li v-for="item in dueSoon" :key="item.id" class="wr-item">
                <span class="wr-name">{{ item.name }}</span>
                <span class="wr-chip">{{ dueText(item.dueOn, now) }}</span>
                <button type="button" class="wr-btn" @click="openDueItems(item.id)">Abrir</button>
              </li>
            </ul>
          </template>
        </section>

        <section v-else-if="step === 'waiting'" class="wr-section" aria-label="Aguardando">
          <h3>{{ stepIndex + 1 }}. Aguardando</h3>
          <ReviewWaiting :today="now" />
        </section>

        <!-- o que foi guardado para depois volta a aparecer aqui, nunca antes -->
        <section v-else-if="step === 'someday'" class="wr-section" aria-label="Um dia">
          <h3>{{ stepIndex + 1 }}. Um dia</h3>
          <p v-if="someday.items.value.length" class="wr-hint">
            O que você guardou para depois. Pode deixar aqui, trazer de volta ou apagar.
          </p>
          <SomedayList :limit="SOMEDAY_SHOWN" />
          <button type="button" class="wr-link wr-archive" @click="openTaskArchive">
            {{
              someday.items.value.length > SOMEDAY_SHOWN
                ? `Ver as ${someday.items.value.length} e a lixeira`
                : 'Abrir “Um dia” e a lixeira'
            }}
          </button>
        </section>

        <!-- a semana que vem -->
        <section v-else class="wr-section" aria-label="Próxima semana">
          <h3>{{ stepIndex + 1 }}. Próxima semana</h3>
          <ReviewPriorities ref="priorities" :next-week="sections.nextWeek" />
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
import BrainDumpInbox from '~/features/cognitive/components/BrainDumpInbox.vue';
import ReviewPriorities from '~/features/planning/components/ReviewPriorities.vue';
import ReviewWaiting from '~/features/planning/components/ReviewWaiting.vue';
import SomedayList from '~/features/planning/components/SomedayList.vue';
import ProjectObserver from '~/features/planning/components/ProjectObserver.vue';
import CyclePlanReview from '~/features/mirror/components/CyclePlanReview.vue';
import { useWeeklyReviewSummary } from '~/composables/useWeeklyReviewSummary';
import { useBrainDump } from '~/composables/useBrainDump';
import { useSomeday } from '~/composables/useSomeday';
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
import { openDueItems, useDueItems } from '~/composables/useDueItems';
import { dueText, dueUntil } from '~/composables/utils/dueItems';
import { addDays, dayToDeadline, todayKey } from '~/composables/utils/dayKeys';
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
/** A semana que vem inteira, para quem revisa no domingo. */
const DUE_AHEAD_DAYS = 8;
const { items: dueItems, ensure: ensureDueItems } = useDueItems();
const dueLimit = computed(() => addDays(now.value, DUE_AHEAD_DAYS));
const dueSoon = computed(() => dueUntil(dueItems.value, dueLimit.value));
const reviewingProject = ref('');
const saving = ref(false);
const sections = computed(() =>
  reviewSections(taskStore.tasks as any[], now.value, effective.value.dailyCapacityMinutes),
);

type StepId = 'retro' | 'rhythm' | 'inbox' | 'dates' | 'waiting' | 'someday' | 'next';
const inbox = useBrainDump();
/** Sem a Descarga (Configurações), o passo dela não existe. */
const steps = computed(() => {
  const all: Array<{ id: StepId; label: string; short: string }> = [
    { id: 'retro', label: 'Retrospectiva', short: 'Semana' },
    { id: 'rhythm', label: 'Metas e ritmo', short: 'Ritmo' },
    { id: 'inbox', label: 'Descarga', short: 'Descarga' },
    { id: 'dates', label: 'Prazos', short: 'Prazos' },
    { id: 'waiting', label: 'Aguardando', short: 'Espera' },
    { id: 'someday', label: 'Um dia', short: 'Um dia' },
    { id: 'next', label: 'Próxima semana', short: 'Próxima' },
  ];
  return all.filter(({ id }) => id !== 'inbox' || inbox.isEnabled.value);
});
const DONE_SHOWN = 8;
/** A lista pode ser longa: aqui entra só o mais recente. */
const SOMEDAY_SHOWN = 8;

const step = ref<StepId>('retro');
const stepIndex = computed(() => steps.value.findIndex((item) => item.id === step.value));
const isLast = computed(() => stepIndex.value === steps.value.length - 1);
const go = (delta: number) => {
  const next = steps.value[Math.min(steps.value.length - 1, Math.max(0, stepIndex.value + delta))]!;
  step.value = next.id;
};

const { summary, loading, failed } = useWeeklyReviewSummary(isOpen, now);

const someday = useSomeday();
const priorities = ref<InstanceType<typeof ReviewPriorities> | null>(null);
watch(isOpen, (open) => {
  if (!open) return;
  void someday.load();
  void inbox.refresh();
});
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
  void ensureDueItems();
});

const close = () => closeWeeklyReview();
/** O plano e o resumo do mês moram na Evolução. */
function openEvolution(tab: 'rhythm' | 'month') {
  close();
  void router?.push(`/evolution?tab=${tab}`);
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
    await priorities.value?.renew();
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

<style scoped src="./weekly-review.css"></style>
