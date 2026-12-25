<template>
  <!-- vale na hora: não espera o "Salvar" -->
  <div class="absence">
    <h3>Ausência</h3>
    <p>
      Férias, doença ou viagem: nos dias marcados nada vence, cobra ou avisa, e a rotina e os hábitos
      param. Depois tudo volta sozinho. Dias que já passaram também valem. Só os vencimentos e os
      lembretes com a hora que você marcou continuam avisando.
    </p>
    <form class="absence-form" novalidate @submit.prevent="submit">
      <label>De <input v-model="from" type="date" required @change="followFrom" /></label>
      <label>até <input v-model="to" type="date" :min="from" required /></label>
      <button type="submit" :disabled="busy || !from || !to">Marcar ausência</button>
    </form>
    <p v-if="error" class="absence-error" role="alert">{{ error }}</p>
    <DueList v-if="draftDue.length" :tasks="draftDue" />

    <ul v-if="absences.length" class="periods" aria-label="Períodos marcados">
      <li v-for="period in absences" :key="period.id">
        <div class="period">
          <span>
            {{ rangeText(period) }}
            <small v-if="isNow(period)">agora</small>
          </span>
          <span class="period-actions">
            <button v-if="isNow(period)" type="button" :disabled="busy" @click="end(period)">
              Voltei antes
            </button>
            <button
              type="button"
              :disabled="busy"
              :aria-label="`Apagar a ausência ${rangeText(period)}`"
              @click="remove(period)"
            >
              Apagar
            </button>
          </span>
        </div>
        <DueList v-if="period.to >= today" :tasks="dueWithin(tasks, period)" />
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { DaySpan } from '~/composables/utils/absence';
import DueList from '~/features/absence/components/DueList.vue';
import { dueWithin } from '~/features/absence/composables/comebackPlan';
import { useAbsence } from '~/features/absence/composables/useAbsence';
import { useTaskStore } from '~/stores/task';

const props = defineProps<{ active: boolean }>();
const { absences, busy, today, load, mark, end, remove } = useAbsence();
const taskStore = useTaskStore();
const tasks = computed(() => taskStore.tasks as any[]);

const from = ref('');
const to = ref('');
const error = ref('');

const isNow = (period: DaySpan) => period.from <= today.value && today.value <= period.to;
const fullDay = (day: string) => day.split('-').reverse().join('/');
const rangeText = (period: DaySpan) =>
  period.from === period.to ? fullDay(period.from) : `${fullDay(period.from)} a ${fullDay(period.to)}`;

/** O que venceria nos dias escolhidos, antes de marcar. */
const draftDue = computed(() =>
  from.value && to.value >= from.value ? dueWithin(tasks.value, { from: from.value, to: to.value }) : [],
);

function followFrom() {
  if (!to.value || to.value < from.value) to.value = from.value;
}

async function submit() {
  error.value = '';
  const problem = await mark({ from: from.value, to: to.value });
  if (problem !== null) {
    error.value = problem;
    return;
  }
  from.value = '';
  to.value = '';
}

watch(
  () => props.active,
  (active) => {
    error.value = '';
    if (active) void load();
  },
  { immediate: true },
);
</script>

<style scoped>
.absence {
  display: grid;
  gap: 0.6rem;
  margin-top: 1.5rem;
}

h3 {
  margin: 0;
  font-size: 1.05rem;
}

p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.85rem;
}

.absence-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 0.8rem;
  font-size: 0.95rem;
}

.absence-form label {
  display: flex;
  align-items: center;
  gap: 0.4rem;
}

input {
  min-height: 2.4rem;
  padding: 0.3rem 0.6rem;
  border: 1px solid rgba(212, 165, 55, 0.35);
  border-radius: 6px;
  background: hsl(24, 30%, 12%);
  color: var(--ink);
  color-scheme: dark;
  font: inherit;
}

button {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}

button:disabled {
  opacity: 0.55;
  cursor: default;
}

.periods {
  margin: 0;
  padding: 0;
  list-style: none;
}

.periods li {
  padding: 0.5rem 0;
  border-top: 1px solid rgba(212, 165, 55, 0.2);
}

.period {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.4rem 0.8rem;
  font-size: 0.95rem;
}

.period small {
  margin-left: 0.4rem;
  color: var(--accent);
}

.period-actions {
  display: flex;
  gap: 0.4rem;
}

.absence-error {
  color: #ffb4a8;
  font-weight: 700;
}

@media (max-width: 600px) {
  button,
  input {
    min-height: 44px;
  }
}
</style>
