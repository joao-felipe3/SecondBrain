<template>
  <!-- Revisão da semana, em passos: o que foi feito, o ritmo dos projetos, a Descarga, os prazos, o que espera alguém, o que
       ficou para um dia e as prioridades da semana que vem. A tecla R abre -->
  <v-dialog
    :model-value="isOpen"
    max-width="1180"
    content-class="weekly-review-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="onToggle"
  >
    <div v-if="isOpen" class="wr-scroll" role="dialog" aria-label="Revisão semanal">
      <ScrollPanel title="Revisão da Semana" :subtitle="rangeLabel" @close="close">
        <div class="wr-index">
          <nav class="wr-steps" aria-label="Passos da revisão">
            <button
              v-for="(item, index) in steps"
              :key="item.id"
              type="button"
              class="wr-step"
              :class="{ 'is-current': step === item.id, 'is-done': seen.has(item.id) }"
              :aria-current="step === item.id ? 'step' : undefined"
              :aria-label="item.count ? `${item.label}, ${item.count} para decidir` : item.label"
              @click="step = item.id"
            >
              <span class="wr-step-seal" aria-hidden="true">{{ index + 1 }}</span>
              <span class="wr-step-label">{{ item.label }}</span>
              <span v-if="item.count" class="wr-step-count" aria-hidden="true">{{ item.count }}</span>
            </button>
          </nav>
          <p class="wr-note">{{ lastLabel }}</p>
        </div>

        <ReviewPages :title="current.title" :step="step">
          <!-- 1. o que foi feito -->
          <section v-if="step === 'retro'" class="wr-section" aria-label="Retrospectiva">
            <ReviewRetro
              :summary="summary"
              :loading="loading"
              :failed="failed"
              @open-month="openEvolution('month')"
            />
          </section>

          <!-- 2. metas e ritmo dos projetos -->
          <section v-else-if="step === 'rhythm'" class="wr-section" aria-label="Metas e ritmo">
            <ReviewRhythm
              :summary="summary"
              :loading="loading"
              :failed="failed"
              @open-plan="openEvolution('rhythm')"
            />
          </section>

          <!-- a Descarga: cada pensamento ganha um destino -->
          <section v-else-if="step === 'inbox'" class="wr-section" aria-label="Descarga">
            <p v-if="inbox.items.value.length" class="wr-hint">Um destino para cada pensamento solto.</p>
            <BrainDumpInbox paper />
          </section>

          <!-- o que venceu e o que está solto -->
          <section v-else-if="step === 'dates'" class="wr-section" aria-label="Prazos">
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
            <ReviewWaiting :today="now" />
          </section>

          <!-- o que foi guardado para depois volta a aparecer aqui, nunca antes -->
          <section v-else-if="step === 'someday'" class="wr-section" aria-label="Um dia">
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
            <ReviewPriorities ref="priorities" :next-week="sections.nextWeek" />
          </section>
        </ReviewPages>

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
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import BrainDumpInbox from '~/features/cognitive/components/BrainDumpInbox.vue';
import ReviewPages from '~/features/planning/components/ReviewPages.vue';
import ReviewPriorities from '~/features/planning/components/ReviewPriorities.vue';
import ReviewRetro from '~/features/planning/components/ReviewRetro.vue';
import ReviewRhythm from '~/features/planning/components/ReviewRhythm.vue';
import ReviewWaiting from '~/features/planning/components/ReviewWaiting.vue';
import SomedayList from '~/features/planning/components/SomedayList.vue';
import { useWeeklyReviewSummary } from '~/composables/useWeeklyReviewSummary';
import { useBrainDump } from '~/composables/useBrainDump';
import { useSomeday } from '~/composables/useSomeday';
import { shortDay } from '~/composables/utils/weeklyReviewSummary';
import { isWaiting } from '~/composables/utils/waiting';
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
import type { Task } from '~/models/Task';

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
const saving = ref(false);
const sections = computed(() =>
  reviewSections(taskStore.tasks, now.value, effective.value.dailyCapacityMinutes),
);

type StepId = 'retro' | 'rhythm' | 'inbox' | 'dates' | 'waiting' | 'someday' | 'next';
const inbox = useBrainDump();
/** Sem a Descarga (Configurações), o passo dela não existe. `count`: o que está à espera de uma decisão. */
const steps = computed(() => {
  const { overdue, undated, undatedHidden } = sections.value;
  const all: Array<{ id: StepId; label: string; title: string; count?: number }> = [
    { id: 'retro', label: 'Retrospectiva', title: 'Retrospectiva da semana' },
    { id: 'rhythm', label: 'Metas e ritmo', title: 'Metas e ritmo dos projetos' },
    {
      id: 'inbox',
      label: 'Descarga',
      title: 'Esvaziar a Descarga',
      count: inbox.items.value.length,
    },
    {
      id: 'dates',
      label: 'Prazos',
      title: 'Prazos',
      count: overdue.length + undated.length + undatedHidden,
    },
    {
      id: 'waiting',
      label: 'Aguardando',
      title: 'Aguardando',
      count: taskStore.tasks.filter(isWaiting).length,
    },
    { id: 'someday', label: 'Um dia', title: 'Um dia' },
    { id: 'next', label: 'Próxima semana', title: 'Próxima semana' },
  ];
  return all.filter(({ id }) => id !== 'inbox' || inbox.isEnabled.value);
});
/** A lista pode ser longa: aqui entra só o mais recente. */
const SOMEDAY_SHOWN = 8;

const step = ref<StepId>('retro');
const stepIndex = computed(() => steps.value.findIndex((item) => item.id === step.value));
const current = computed(() => steps.value[stepIndex.value] ?? steps.value[0]!);
/** Os passos por onde a pessoa já passou nesta abertura. */
const seen = ref(new Set<StepId>());
watch(step, (_, left) => seen.value.add(left));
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
const rangeLabel = computed(() => {
  const retro = summary.value?.retrospective;
  return retro?.from ? `${shortDay(retro.from)} a ${shortDay(retro.to)}` : 'os últimos 7 dias';
});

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
  void nextTick(() => seen.value.clear());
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

async function moveTo(task: Task, day: string) {
  const saved = await taskStore.updateTask(task._id, { deadline: dayToDeadline(day) });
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
