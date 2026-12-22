<template>
  <!-- Plano do dia: o que fazer primeiro, o que está em risco e como encaixar blocos. A tecla H abre -->
  <v-dialog
    :model-value="isOpen"
    max-width="900"
    content-class="dayplan-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="onToggle"
  >
    <div v-if="isOpen" class="dp-scroll">
      <ScrollPanel title="Plano do Dia" :subtitle="subtitle" @close="close">
        <!-- com a Sanidade crítica, recuperar vem antes de qualquer missão (Fase 14, item 20) -->
        <section v-if="recoverFirst" class="dp-section" aria-label="Recuperar primeiro">
          <h3><span class="dp-seal" aria-hidden="true">☾</span> Recuperar primeiro</h3>
          <ul class="dp-list">
            <li class="dp-item">
              <span class="dp-name">Quest de Recuperação</span>
              <span class="dp-chip">2 ou 10 min</span>
              <button type="button" class="dp-btn" @click="recover">Começar</button>
            </li>
          </ul>
        </section>

        <p v-if="isEmpty" class="dp-empty">
          Nada pede pressa hoje. Aproveite para adiantar o que quiser.
        </p>

        <section v-if="blocks.length" class="dp-section" aria-label="Blocos sugeridos">
          <h3><span class="dp-seal" aria-hidden="true">⚔</span> Blocos sugeridos</h3>
          <p class="dp-note">
            Sugestões para hoje ({{ capacityPomodoros }} pomodoros de capacidade); nada é agendado.
            <template v-if="modeNote">{{ modeNote }}.</template>
          </p>
          <p v-if="lightNote" class="dp-note">{{ lightNote }}</p>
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
          <h3><span class="dp-seal" aria-hidden="true">✦</span> Para hoje</h3>
          <p v-if="explanation?.summary" class="dp-note dp-explain-summary">
            ✨ {{ explanation.summary }}
          </p>
          <p v-if="explainNote" class="dp-note" role="status">{{ explainNote }}</p>
          <ul class="dp-list">
            <li v-for="item in top" :key="item.task._id" class="dp-item">
              <span class="dp-name">{{ item.task.name }}</span>
              <span v-for="reason in item.reasons" :key="reason" class="dp-chip">{{ reason }}</span>
              <span v-if="explanation?.whyById[item.task._id]" class="dp-why">
                {{ explanation.whyById[item.task._id] }}
              </span>
            </li>
          </ul>
          <button type="button" class="dp-more dp-explain" :disabled="explaining" @click="explain">
            {{ explaining ? 'Pensando…' : '✨ Explicar com IA' }}
          </button>
        </section>

        <section v-if="risks.length" class="dp-section" aria-label="Em risco">
          <h3><span class="dp-seal dp-seal--risk" aria-hidden="true">!</span> Em risco</h3>
          <ul class="dp-list">
            <li v-for="risk in risks" :key="risk.task._id" class="dp-item dp-item--risk">
              <span class="dp-name">{{ risk.task.name }}</span>
              <span class="dp-chip dp-chip--risk">{{ risk.reason }}</span>
              <button type="button" class="dp-btn" @click="reschedule(risk)">
                Replanejar para {{ shortDay(risk.suggestedDay) }}
              </button>
            </li>
          </ul>
        </section>

        <section v-if="today.shown.length" class="dp-section" aria-label="Hoje">
          <h3><span class="dp-seal" aria-hidden="true">☼</span> Hoje</h3>
          <ul class="dp-list">
            <li v-for="item in visibleToday" :key="item.task._id" class="dp-item">
              <span class="dp-name">{{ item.task.name }}</span>
            </li>
          </ul>
          <button v-if="today.hidden.length" type="button" class="dp-more" @click="showAll = !showAll">
            {{ showAll ? 'Mostrar menos' : `mais ${today.hidden.length}` }}
          </button>
        </section>

        <template #footer>
          <button type="button" class="dp-link" @click="goToReview">Revisão semanal</button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { useTaskStore } from '~/stores/task';
import { useSettings } from '~/composables/useSettings';
import { usePomodoro } from '~/composables/usePomodoro';
import { notify } from '~/composables/ui/useNotice';
import {
  closeDayPlan,
  handleDayPlanShortcut,
  useDayPlanDialog,
} from '~/composables/ui/useDayPlanDialog';
import { enterFocusMode } from '~/composables/ui/useFocusMode';
import { openWeeklyReview } from '~/composables/ui/useWeeklyReviewDialog';
import { dayToDeadline } from '~/composables/utils/dayKeys';
import { todayKey } from '~/composables/utils/quickAddParser';
import { capacityNote } from '~/composables/utils/dayEnergy';
import { lightDayNote } from '~/composables/utils/effort';
import { currentCharacter } from '~/composables/useCharacter';
import { useRecovery } from '~/composables/useRecovery';
import { criticalVitals } from '~/composables/utils/vitals';
import { useDayPlan } from '~/composables/useDayPlan';
import { MINUTES_PER_POMODORO, type RiskItem } from '~/composables/utils/dayPlan';

const taskStore = useTaskStore();
const { ensureSettings } = useSettings();
const pomodoro = usePomodoro();
const { isOpen } = useDayPlanDialog();

const showAll = ref(false);
const now = ref(todayKey());

// o mesmo plano da agenda do calendário: o do servidor quando chega, o cálculo local enquanto isso
const { plan, dayFactor, explanation, explainNote, explaining, explain } = useDayPlan(now);
const modeNote = computed(() => capacityNote(dayFactor.value));
const lightNote = computed(() => lightDayNote(plan.value.lightDay ?? null));
const capacityPomodoros = computed(() => Math.floor(plan.value.capacityMinutes / MINUTES_PER_POMODORO));

const top = computed(() => plan.value.top);
const blocks = computed(() => plan.value.blocks);
const risks = computed(() => plan.value.risks);
const today = computed(() => plan.value.today);
const visibleToday = computed(() =>
  showAll.value ? [...today.value.shown, ...today.value.hidden] : today.value.shown,
);
const isEmpty = computed(() => !top.value.length && !risks.value.length && !today.value.shown.length);

const subtitle = computed(() => {
  const [y, m, d] = now.value.split('-').map(Number);
  const date = new Date(y!, m! - 1, d!, 12);
  const text = date.toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
  return text;
});

const shortDay = (key: string) => `${key.slice(8, 10)}/${key.slice(5, 7)}`;

watch(isOpen, (open) => {
  if (!open) return;
  now.value = todayKey(); // o dia pode ter virado desde a última vez
  showAll.value = false;
  void taskStore.loadTasks();
  void ensureSettings();
});

const { open: openRecovery } = useRecovery();
const recoverFirst = computed(
  () =>
    currentCharacter.value?.status === 'active' &&
    criticalVitals(currentCharacter.value).includes('sanity'),
);

const close = () => closeDayPlan();
const recover = () => {
  close();
  openRecovery();
};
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
  if (pomodoro.startFocus(id)) {
    close();
    enterFocusMode();
  }
}

onMounted(() => window.addEventListener('keydown', handleDayPlanShortcut));
onBeforeUnmount(() => window.removeEventListener('keydown', handleDayPlanShortcut));
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.dayplan-dialog-content {
  height: min(92vh, 900px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}

@media (max-width: 600px) {
  .dayplan-dialog-content {
    margin: 8px !important;
    max-width: calc(100vw - 16px) !important;
    height: calc(100dvh - 16px);
  }
}
</style>

<style scoped>
.dp-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  --seal-red: #8e1408;
  font-family: 'IM Fell English', Georgia, serif;
}

.dp-section {
  margin-bottom: 1rem;
}

/* título de seção com um selo de cera e um filete de tinta */
.dp-section h3 {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  margin: 0 0 0.35rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.5rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.dp-section h3::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, var(--ink-soft), transparent);
}

.dp-seal {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 1.7rem;
  height: 1.7rem;
  border-radius: 47% 53% 45% 55% / 52% 46% 54% 48%;
  background: radial-gradient(circle at 36% 30%, #d25540, #96241a 55%, #5c0f0a);
  box-shadow:
    inset 0 0 0 2px rgba(70, 8, 4, 0.45),
    0 2px 4px rgba(40, 12, 4, 0.5);
  font-family: Georgia, serif;
  font-size: 0.95rem;
  color: #f6d9a8;
}

.dp-seal--risk {
  background: radial-gradient(circle at 36% 30%, #e0902a, #a85a10 55%, #5c2d06);
}

.dp-note,
.dp-empty {
  margin: 0 0 0.5rem;
  font-size: 1.2rem;
  font-style: italic;
  color: var(--ink-soft);
}

.dp-empty {
  text-align: center;
  font-size: 1.4rem;
}

.dp-list {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* cada registro escrito à tinta, como na Lista de Tomos */
.dp-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem 0.5rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.dp-item--risk {
  border-color: rgba(142, 20, 8, 0.6);
}

.dp-name {
  flex: 1 1 14rem;
  font-size: 1.35rem;
  line-height: 1.2;
  color: var(--ink);
}

.dp-chip {
  padding: 0.05rem 0.6rem;
  border: 1.5px solid rgba(36, 16, 2, 0.45);
  border-radius: 999px;
  background: rgba(214, 178, 110, 0.4);
  font-size: 1.05rem;
  color: var(--ink-soft);
}

.dp-chip--risk {
  border-color: rgba(142, 20, 8, 0.6);
  background: rgba(190, 70, 50, 0.22);
  color: #6c0f06;
}

/* botões: faixa vermelha de pontas recortadas, como o "Novo projeto" */
.dp-btn {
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

.dp-btn:hover {
  filter: brightness(1.15);
}

.dp-more,
.dp-link {
  margin-top: 0.4rem;
  border: 0;
  background: none;
  font: inherit;
  font-size: 1.3rem;
  color: var(--ink-soft);
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

.dp-more:hover,
.dp-link:hover {
  color: var(--seal-red);
}

.dp-link {
  margin-top: 0;
}

.dp-why {
  flex: 1 1 100%;
  font-size: 1.15rem;
  font-style: italic;
  color: var(--ink-soft);
}

.dp-explain:disabled {
  opacity: 0.6;
  cursor: default;
}
</style>
