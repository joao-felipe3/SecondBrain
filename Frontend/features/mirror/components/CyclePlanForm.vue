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
            @click="setWeeks(count)"
          >
            {{ count }} semanas
          </button>
        </div>
      </div>

      <div class="weeks" role="group" aria-label="Ritmo das semanas">
        Ritmo das semanas
        <div class="actions">
          <button
            type="button"
            class="chip"
            :aria-pressed="rhythmMode === 'uniform'"
            @click="applyRhythm('uniform')"
          >
            Constante
          </button>
          <button
            type="button"
            class="chip"
            :aria-pressed="rhythmMode === 'wave'"
            @click="applyRhythm('wave')"
          >
            Ondas com deload
          </button>
          <button
            v-if="rhythmMode === 'uniform' && !showWeekEditor"
            type="button"
            class="link"
            @click="showWeekEditor = true"
          >
            Ajustar semana a semana
          </button>
        </div>
        <div v-if="showWeekEditor || rhythmMode !== 'uniform'" class="week-grid">
          <button
            v-for="(kind, idx) in weekKinds"
            :key="idx"
            type="button"
            class="chip week-chip"
            :class="`is-${kind}`"
            :aria-label="`Semana ${idx + 1}: ${INTENSITY_SHORT[kind]}. Clique para trocar.`"
            @click="cycleWeek(idx)"
          >
            {{ idx + 1 }}ª · {{ INTENSITY_SHORT[kind] }}
          </button>
        </div>
        <p v-if="showWeekEditor || rhythmMode !== 'uniform'" class="hint">
          Toque numa semana para alternar: Média (100%) → Pesada (120%) → Leve/deload (70%).
        </p>
      </div>

      <div class="weeks" role="group" aria-label="Dias de recuperação na semana">
        Dias de recuperação deliberada (opcional, até {{ MAX_RECOVERY_WEEKDAYS }})
        <div class="actions">
          <button
            v-for="day in WEEKDAYS"
            :key="day.value"
            type="button"
            class="chip day-chip"
            :aria-pressed="recoveryWeekdays.includes(day.value)"
            :disabled="
              !recoveryWeekdays.includes(day.value) && recoveryWeekdays.length >= MAX_RECOVERY_WEEKDAYS
            "
            @click="toggleWeekday(day.value)"
          >
            {{ day.short }}
          </button>
        </div>
        <p class="hint">
          Nos dias de recuperação, a capacidade cai pela metade, missões pesadas saem das sugestões e as
          Quests de Recuperação ficam à mão.
        </p>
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
import {
  cyclePlan,
  saveCyclePlan,
  type CyclePlanInput,
  type CycleWeeks,
  type WeekIntensity,
} from '~/composables/useCyclePlan';
import {
  GOAL_LIMITS,
  INTENSITY_SHORT,
  MAX_RECOVERY_WEEKDAYS,
  PLAN_WEEKS,
  WEEKDAYS,
  basisText,
  isUniformKinds,
  nextIntensity,
  normalizeWeekKinds,
  planProblem,
  repeatInput,
  startingGoal,
  uniformWeekKinds,
  waveWeekKinds,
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
const weekKinds = ref<WeekIntensity[]>(normalizeWeekKinds(input.weeks, before?.weekKinds));
const recoveryWeekdays = ref<number[]>([...(before?.recoveryWeekdays ?? [])]);
const showWeekEditor = ref(!isUniformKinds(weekKinds.value));
const rhythmMode = computed<'uniform' | 'wave' | 'custom'>(() => {
  if (isUniformKinds(weekKinds.value)) return 'uniform';
  const preset = waveWeekKinds(input.weeks);
  return preset.every((kind, i) => weekKinds.value[i] === kind) ? 'wave' : 'custom';
});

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

function setWeeks(count: CycleWeeks) {
  const wasWave = rhythmMode.value === 'wave';
  input.weeks = count;
  weekKinds.value = wasWave ? waveWeekKinds(count) : normalizeWeekKinds(count, weekKinds.value);
}

function applyRhythm(mode: 'uniform' | 'wave') {
  if (mode === 'uniform') {
    weekKinds.value = uniformWeekKinds(input.weeks);
    showWeekEditor.value = false;
  } else {
    weekKinds.value = waveWeekKinds(input.weeks);
    showWeekEditor.value = true;
  }
}

function cycleWeek(index: number) {
  weekKinds.value = weekKinds.value.map((kind, i) => (i === index ? nextIntensity(kind) : kind));
}

function toggleWeekday(day: number) {
  if (recoveryWeekdays.value.includes(day)) {
    recoveryWeekdays.value = recoveryWeekdays.value.filter((d) => d !== day);
  } else if (recoveryWeekdays.value.length < MAX_RECOVERY_WEEKDAYS) {
    recoveryWeekdays.value = [...recoveryWeekdays.value, day].sort((a, b) => a - b);
  }
}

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
  const payload: CyclePlanInput = {
    weeks: input.weeks,
    mainId: input.mainId,
    mainGoal: input.mainGoal,
    supportId: input.supportId,
    supportGoal: input.supportGoal,
    habitId: input.habitId,
    ...(!isUniformKinds(weekKinds.value) || !isUniformKinds(before?.weekKinds)
      ? { weekKinds: [...weekKinds.value] }
      : {}),
    ...(recoveryWeekdays.value.length > 0 || (before?.recoveryWeekdays?.length ?? 0) > 0
      ? { recoveryWeekdays: [...recoveryWeekdays.value] }
      : {}),
  };
  problem.value = planProblem(payload);
  if (problem.value) return;
  busy.value = true;
  const saved = await saveCyclePlan(payload);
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
  gap: 0.8rem;
}
label,
.weeks {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}
select {
  appearance: auto;
}
.problem {
  color: #ffb4a0;
  font-weight: 600;
}
.weeks .actions {
  gap: 0.4rem;
}
.week-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  margin-top: 0.25rem;
}
.week-chip {
  min-height: 36px;
  padding: 0.15rem 0.7rem;
  font-size: 0.85rem;
}
.week-chip.is-heavy {
  border-color: #d97a54;
  color: #ffd0bc;
}
.week-chip.is-light {
  border-color: #8bb88a;
  color: #cde8c8;
}
.day-chip {
  min-height: 38px;
  padding: 0.15rem 0.65rem;
  font-size: 0.85rem;
}
.day-chip:disabled {
  opacity: 0.45;
  cursor: default;
}
</style>
