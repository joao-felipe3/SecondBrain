<template>
  <!-- A volta depois de sumir: abre sozinha, em qualquer sala, e espera até ser respondida -->
  <v-dialog
    :model-value="isOpen"
    max-width="720"
    content-class="comeback-dialog-content"
    scrim="rgba(8, 4, 2, 0.6)"
    @update:model-value="!$event && dismiss()"
  >
    <div v-if="isOpen && comeback" class="cb-scroll">
      <ScrollPanel title="Que bom te ver de volta" :subtitle="subtitle" @close="dismiss">
        <label v-if="comeback.reason === 'unused'" class="cb-check cb-away">
          <input v-model="wasAway" type="checkbox" />
          <span>
            Contar esses dias como ausência
            <small>{{ awayHint }}</small>
          </span>
        </label>

        <section class="cb-section" aria-labelledby="cb-focus">
          <h3 id="cb-focus">Seus focos de hoje</h3>
          <p v-if="!options.length" class="cb-hint">Nenhuma tarefa aberta para escolher.</p>
          <template v-else>
            <p class="cb-hint">Escolha de 1 a 3. O resto pode esperar.</p>
            <ul class="cb-list">
              <li v-for="task in shownOptions" :key="task._id">
                <label class="cb-check">
                  <input
                    v-model="focusIds"
                    type="checkbox"
                    :value="String(task._id)"
                    :disabled="focusIds.length >= MAX_FOCUS && !focusIds.includes(String(task._id))"
                  />
                  <span>
                    {{ task.name }} <small>{{ dueText(task) }}</small>
                  </span>
                </label>
              </li>
            </ul>
            <button
              v-if="shownOptions.length < options.length"
              type="button"
              class="cb-link"
              @click="limit += STEP"
            >
              Mostrar mais
            </button>
          </template>
        </section>

        <section v-if="overdue.length" class="cb-section" aria-labelledby="cb-overdue">
          <h3 id="cb-overdue">O que venceu</h3>
          <label v-if="tasksLeft" class="cb-bulk">
            <span>{{ tasksLeft === 1 ? '1 tarefa' : `${tasksLeft} tarefas` }}</span>
            <select v-model="forAll" class="cb-select" aria-label="O que fazer com as que venceram">
              <option v-for="fate in ALL_FATES" :key="fate" :value="fate">{{ fateLabel(fate) }}</option>
            </select>
          </label>
          <p v-if="tasksLeft < overdue.length" class="cb-hint">
            {{ overdue.length - tasksLeft === 1 ? 'O hábito passa' : 'Os hábitos passam' }} para hoje.
          </p>
          <details class="cb-each">
            <summary>Escolher uma a uma</summary>
            <ul class="cb-list">
              <li v-for="task in overdue" :key="task._id" class="cb-item">
                <span class="cb-name">
                  {{ task.name }} <small>{{ shortDay(taskDayKey(task)!) }}</small>
                </span>
                <select
                  class="cb-select"
                  :value="fateOf(task)"
                  :aria-label="`O que fazer com “${task.name}”`"
                  @change="choose(task, ($event.target as HTMLSelectElement).value as Fate)"
                >
                  <option v-for="fate in fatesFor(task)" :key="fate" :value="fate">
                    {{ fateLabel(fate) }}
                  </option>
                </select>
              </li>
            </ul>
          </details>
        </section>

        <p v-if="problem" class="cb-error" role="alert">{{ problem }}</p>

        <template #footer>
          <button type="button" class="cb-link" :disabled="busy" @click="dismiss">Agora não</button>
          <button
            type="button"
            class="cb-btn"
            :disabled="busy || (options.length > 0 && !focusIds.length)"
            @click="submit"
          >
            {{ busy ? 'Arrumando…' : 'Recomeçar' }}
          </button>
        </template>
      </ScrollPanel>
    </div>
  </v-dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import ScrollPanel from '~/components/ui/panels/ScrollPanel.vue';
import { sessionLocked } from '~/composables/api/session';
import { useSettings } from '~/composables/useSettings';
import { dayToDate, todayKey } from '~/composables/utils/dayKeys';
import { taskDayKey } from '~/composables/utils/taskDates';
import { shortDay } from '~/composables/utils/waiting';
import {
  MAX_FOCUS,
  defaultFate,
  fatesFor,
  focusOptions,
  nextMonday,
  overdueOnReturn,
  settle,
  type Fate,
} from '~/features/absence/composables/comebackPlan';
import { useAbsence } from '~/features/absence/composables/useAbsence';
import { isHabitTask } from '~/features/tasks/composables/kanbanRules';
import { dueText } from '~/features/tasks/composables/taskRow';
import { useTaskStore } from '~/stores/task';
import type { TaskLike } from '~/models/Task';

const STEP = 6;
const ALL_FATES: Fate[] = ['today', 'monday', 'undated', 'archive', 'keep'];

const { comeback, busy, answer, dismiss } = useAbsence();
const { effective } = useSettings();
const taskStore = useTaskStore();

const wasAway = ref(true);
const focusIds = ref<string[]>([]);
const limit = ref(STEP);
const forAll = ref<Fate>('monday');
/** O que a pessoa escolheu para uma tarefa só. */
const chosen = ref<Record<string, Fate>>({});
const problem = ref('');
const today = ref(todayKey());

const isOpen = computed(() => Boolean(comeback.value) && !sessionLocked.value);
watch(
  isOpen,
  (open) => {
    if (!open) return;
    today.value = todayKey();
    wasAway.value = true;
    focusIds.value = [];
    limit.value = STEP;
    forAll.value = 'monday';
    chosen.value = {};
    problem.value = '';
  },
  { immediate: true },
);

const subtitle = computed(() => {
  if (!comeback.value) return '';
  const { from, to, reason } = comeback.value;
  if (reason === 'away') return `Sua ausência foi de ${shortDay(from)} a ${shortDay(to)}`;
  const days = Math.round((dayToDate(to).getTime() - dayToDate(from).getTime()) / 86_400_000) + 1;
  return `Foram ${days} dias sem abrir o app`;
});
const awayHint = computed(() =>
  effective.value.gamificationEnabled
    ? 'A sequência volta, e o que venceu neles passa a contar de hoje.'
    : 'O que venceu neles passa a contar de hoje.',
);

const options = computed(() => focusOptions(taskStore.tasks, today.value));
const shownOptions = computed(() => options.value.slice(0, limit.value));
/** O foco que venceu vai para hoje: sai desta lista. */
const overdue = computed(() =>
  overdueOnReturn(taskStore.tasks, today.value).filter(
    (task) => !focusIds.value.includes(String(task._id)),
  ),
);
const tasksLeft = computed(() => overdue.value.filter((task) => !isHabitTask(task)).length);

const fateLabel = (fate: Fate): string =>
  ({
    today: 'Hoje',
    monday: `Segunda, ${shortDay(nextMonday(today.value))}`,
    undated: 'Tirar a data',
    archive: 'Guardar em “Um dia”',
    keep: 'Deixar como está',
  })[fate];

const fateOf = (task: TaskLike): Fate =>
  chosen.value[String(task._id)] ?? defaultFate(task, forAll.value);
const choose = (task: TaskLike, fate: Fate) => {
  chosen.value = { ...chosen.value, [String(task._id)]: fate };
};

async function submit() {
  problem.value = '';
  const refused = await answer({
    wasAway: comeback.value?.reason === 'unused' && wasAway.value,
    focusTaskIds: focusIds.value,
    ...settle(
      overdue.value.map((task) => ({ task, fate: fateOf(task) })),
      today.value,
    ),
  });
  problem.value = refused ?? '';
}
</script>

<style>
/* o diálogo é teleportado: o tamanho da folha vem de uma regra sem escopo */
.comeback-dialog-content {
  height: min(88vh, 760px);
  overflow: visible !important;
  box-shadow: none !important;
  background: transparent !important;
}
</style>

<style scoped>
.cb-scroll {
  height: 100%;
  --ink: #241002;
  --ink-soft: #3f220a;
  font-family: 'IM Fell English', Georgia, serif;
  color: var(--ink);
}

.cb-section {
  margin-top: 1.2rem;
}

.cb-section h3 {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  margin: 0 0 0.4rem;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.5rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.cb-section h3::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, var(--ink-soft), transparent);
}

.cb-hint,
.cb-error {
  margin: 0 0 0.4rem;
  font-size: 1.1rem;
  font-style: italic;
  color: var(--ink-soft);
}

.cb-error {
  margin-top: 0.8rem;
  font-style: normal;
  color: #8e1408;
}

.cb-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.cb-check {
  display: flex;
  align-items: flex-start;
  gap: 0.65rem;
  padding: 0.35rem 0.2rem;
  font-size: 1.2rem;
  line-height: 1.25;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.cb-check input {
  flex: none;
  width: 20px;
  height: 20px;
  margin: 0.1rem 0 0;
  accent-color: #7a1e12;
  cursor: pointer;
}

.cb-check input:disabled {
  cursor: default;
}

.cb-check:has(input:disabled) {
  opacity: 0.6;
  cursor: default;
}

.cb-check small,
.cb-name small {
  font-size: 1rem;
  font-style: italic;
  color: var(--ink-soft);
}

.cb-away {
  margin-top: 0.4rem;
  padding: 0.6rem 0.75rem;
  border: 2px solid rgba(36, 16, 2, 0.4);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
}

.cb-away small {
  display: block;
}

.cb-bulk,
.cb-item {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.35rem 0.8rem;
  font-size: 1.2rem;
}

.cb-item {
  padding: 0.4rem 0;
  border-top: 1px solid rgba(36, 16, 2, 0.22);
}

.cb-name {
  flex: 1 1 12rem;
  min-width: 0;
  overflow-wrap: anywhere;
  line-height: 1.2;
}

.cb-select {
  min-height: 38px;
  padding: 0.2rem 2rem 0.2rem 0.6rem;
  border: 1.5px solid rgba(36, 16, 2, 0.5);
  border-radius: 6px;
  background: #fff7de
    url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 6'%3E%3Cpath d='M1 1l4 4 4-4' fill='none' stroke='%23241002' stroke-width='1.5'/%3E%3C/svg%3E")
    no-repeat right 0.7rem center / 10px;
  appearance: none;
  font: inherit;
  font-size: 1.1rem;
  color: var(--ink);
}

.cb-each {
  margin-top: 0.4rem;
}

.cb-each summary {
  width: max-content;
  padding: 0.3rem 0;
  font-size: 1.1rem;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

/* a mesma faixa vermelha da Revisão da Semana */
.cb-btn {
  padding: 0.35rem 1.8rem;
  border: 0;
  background:
    linear-gradient(180deg, rgba(255, 225, 190, 0.18), transparent 45%),
    linear-gradient(180deg, #8f2a1b, #5a130b);
  clip-path: polygon(0 0, 100% 0, 94% 50%, 100% 100%, 0 100%, 6% 50%);
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.35rem;
  color: #f8e3b4;
  text-shadow: 0 1px 2px rgba(0, 0, 0, 0.6);
  cursor: pointer;
}

.cb-btn:hover:not(:disabled) {
  filter: brightness(1.15);
}

.cb-btn:disabled,
.cb-link:disabled {
  opacity: 0.55;
  cursor: default;
}

/* o recorte da faixa esconderia o contorno do foco */
.cb-btn:focus-visible {
  text-decoration: underline;
  text-underline-offset: 4px;
  filter: brightness(1.25);
}

.cb-link {
  padding: 0.3rem 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 1.15rem;
  color: inherit;
  text-decoration: underline;
  text-underline-offset: 4px;
  cursor: pointer;
}

@media (max-width: 600px) {
  .cb-check small,
  .cb-name small {
    display: block;
  }

  .cb-check {
    min-height: 44px;
    padding-block: 0.6rem;
  }

  .cb-btn,
  .cb-link,
  .cb-select,
  .cb-each summary {
    min-height: 44px;
  }

  .cb-each summary {
    line-height: 34px;
  }
}
</style>
