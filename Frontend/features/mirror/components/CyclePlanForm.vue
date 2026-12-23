<template>
  <form class="card form" @submit.prevent="save">
    <p v-if="!options && !failed" class="hint">Procurando seus projetos…</p>
    <p v-else-if="!options" class="hint" role="status">
      Não foi possível ler agora.
      <button type="button" class="link" @click="load">Tentar de novo</button>
    </p>
    <p v-else-if="!options.projects.length">
      O plano parte de um projeto, e nenhum está aberto. Crie um na Biblioteca primeiro.
    </p>
    <template v-else>
      <p v-if="goalText" class="hint">Seu objetivo: {{ goalText }}</p>
      <label>
        O que vem primeiro
        <select v-model="input.mainId" name="main" @change="pickMain">
          <option value="" disabled>Escolha um projeto</option>
          <option v-for="project in options.projects" :key="project.id" :value="project.id">
            {{ project.name }}
          </option>
        </select>
      </label>
      <template v-if="mainProject">
        <label>
          Horas de foco por semana
          <input
            v-model.number="mainHours"
            name="main-hours"
            type="number"
            step="0.5"
            min="0.5"
            max="40"
          />
        </label>
        <p class="hint">{{ basisText(mainProject, options) }}</p>
      </template>

      <label v-if="mainProject && options.projects.length > 1">
        Apoio (opcional)
        <select v-model="input.supportId" name="support" @change="pickSupport">
          <option :value="null">Nenhum</option>
          <option
            v-for="project in options.projects.filter(({ id }) => id !== input.mainId)"
            :key="project.id"
            :value="project.id"
          >
            {{ project.name }}
          </option>
        </select>
      </label>
      <label v-if="input.supportId">
        Horas do apoio por semana
        <input
          v-model.number="supportHours"
          name="support-hours"
          type="number"
          step="0.5"
          min="0.5"
          max="40"
        />
      </label>

      <label v-if="options.habits.length">
        Hábito para não deixar cair (opcional)
        <select v-model="input.habitId" name="habit">
          <option :value="null">Nenhum</option>
          <option v-for="habit in options.habits" :key="habit.id" :value="habit.id">
            {{ habit.name }}
          </option>
        </select>
      </label>

      <div class="weeks" role="group" aria-label="Quanto tempo dura">
        Quanto tempo dura
        <div class="actions">
          <button
            v-for="count in PLAN_WEEKS"
            :key="count"
            type="button"
            class="chip"
            :aria-pressed="input.weeks === count"
            @click="input.weeks = count"
          >
            {{ count }} semanas
          </button>
        </div>
      </div>
      <p v-if="restarts" class="hint">Trocar o principal recomeça as semanas a partir de hoje.</p>
    </template>
    <p v-if="problem" class="problem" role="alert">{{ problem }}</p>
    <div class="actions">
      <button v-if="options?.projects.length" type="submit" class="btn" :disabled="busy">Guardar</button>
      <button type="button" class="link" @click="emit('close')">Cancelar</button>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { useApi } from '~/composables/api/useApi';
import { cyclePlan, saveCyclePlan, type CyclePlanInput } from '~/composables/useCyclePlan';
import {
  GOAL_LIMITS,
  PLAN_WEEKS,
  basisText,
  planProblem,
  repeatInput,
  startingGoal,
  type PlanOptions,
} from '~/features/mirror/utils/cyclePlan';
import type { PortraitView } from '~/features/mirror/utils/techniques';

const emit = defineEmits<{ close: [] }>();

const before = cyclePlan.value;
const input = reactive<CyclePlanInput>(
  before
    ? repeatInput(before)
    : { weeks: 6, mainId: '', mainGoal: 0, supportId: null, supportGoal: null, habitId: null },
);
const options = ref<PlanOptions | null>(null);
/** O que a pessoa escreveu em "O que você contou": só um lembrete. */
const goalText = ref('');
const failed = ref(false);
const busy = ref(false);
const problem = ref('');

const project = (id: string | null) => options.value?.projects.find((item) => item.id === id);
const mainProject = computed(() => project(input.mainId));
const restarts = computed(
  () => !!before && !before.over && !!input.mainId && input.mainId !== before.main.projectId,
);

/** O campo mostra horas; o plano guarda minutos. Campo apagado vale zero, e o aviso explica. */
const hoursOf = (key: 'mainGoal' | 'supportGoal') =>
  computed({
    get: (): number | string => (input[key] ? input[key]! / 60 : ''),
    set: (value) => {
      input[key] = Math.round((Number(value) || 0) * 60);
    },
  });
const mainHours = hoursOf('mainGoal');
const supportHours = hoursOf('supportGoal');

function pickMain() {
  input.mainGoal = startingGoal(mainProject.value);
  if (input.supportId === input.mainId) input.supportId = null;
  pickSupport();
}
function pickSupport() {
  input.supportGoal = input.supportId
    ? Math.max(GOAL_LIMITS.min, Math.min(startingGoal(project(input.supportId)), input.mainGoal - 30))
    : null;
}

async function load() {
  failed.value = false;
  const [found, portrait] = await Promise.all([
    useApi('/mirror/plan/options').get<PlanOptions>(),
    useApi('/mirror/portrait').get<PortraitView>(),
  ]);
  goalText.value = portrait.data?.said?.goal ?? '';
  if (found.error || !Array.isArray(found.data?.projects)) {
    failed.value = true;
    return;
  }
  options.value = found.data;
  // o que o plano usava pode ter sido fechado ou encerrado
  if (!project(input.mainId)) input.mainId = '';
  if (!project(input.supportId)) input.supportId = null;
  if (!found.data.habits.some(({ id }) => id === input.habitId)) input.habitId = null;
}

async function save() {
  if (!input.supportId) input.supportGoal = null;
  problem.value = planProblem(input);
  if (problem.value) return;
  busy.value = true;
  const saved = await saveCyclePlan({ ...input });
  busy.value = false;
  if (saved) emit('close');
  else problem.value = 'Não foi possível guardar agora.';
}

onMounted(load);
</script>

<style scoped src="./mirrorPanel.css"></style>
<style scoped>
/* vence o espaço menor de .card */
.card.form {
  gap: 0.7rem;
}
label,
.weeks {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
input,
select {
  width: 100%;
  min-height: 2.1rem;
  padding: 0.25rem 0.5rem;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 6px;
  background: rgba(255, 250, 232, 0.9);
  color: #3f220a;
  font: inherit;
  font-size: 0.95rem;
}
select {
  appearance: auto;
}
.problem {
  color: #8e1408;
  font-size: 0.85rem;
  font-weight: 600;
}
.weeks .actions {
  gap: 0.4rem;
}
.chip {
  min-height: 2.1rem;
  padding: 0.2rem 0.6rem;
  border: 1px solid rgba(74, 42, 12, 0.5);
  border-radius: 999px;
  background: rgba(255, 250, 232, 0.9);
  color: #3f220a;
  font: inherit;
  font-size: 0.85rem;
  cursor: pointer;
}
.chip[aria-pressed='true'] {
  border-color: #3f0c05;
  background: #7a1d10;
  color: #f8e3b4;
}
:is(.chip, input, select):focus-visible {
  outline: 2px solid #8b2615;
  outline-offset: 2px;
}
html.is-phone :is(.chip, input, select) {
  min-height: 44px;
}
</style>
