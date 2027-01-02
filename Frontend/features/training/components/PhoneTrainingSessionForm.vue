<!-- Marcar um treino novo: nome, dia, tipo, duração e os exercícios do catálogo. -->
<template>
  <PhoneAcademyBottom title="Novo treino" close-text="" @close="leave">
    <form id="session-form" class="form" @submit.prevent="submit">
      <input
        v-model="title"
        class="lf-input"
        maxlength="120"
        autocomplete="off"
        aria-label="Nome do treino"
        placeholder="Nome. Ex.: Costas e bíceps"
      />
      <p class="tp-label">Dia</p>
      <PhoneTrainingDays v-model="day" :days="days" label="Dia do treino" any-day />
      <div class="tp-pair">
        <PhoneTrainingSelect v-model="kind" :options="KINDS" label="Tipo" />
        <PhoneTrainingSelect v-model="minutes" :options="MINUTES" label="Duração" />
      </div>

      <template v-if="planned.length">
        <h3 class="lf-heading">
          Exercícios<small>{{ planned.length }}</small>
        </h3>
        <ul class="tp-rows">
          <li v-for="(item, i) in planned" :key="i">
            <div class="exercise">
              <span>{{ item.name }}</span>
              <button
                type="button"
                class="goal"
                :aria-expanded="editing === i"
                :aria-label="`Séries e repetições de ${item.name}: ${item.targetSets} de ${item.targetReps}`"
                @click="editing = editing === i ? -1 : i"
              >
                {{ item.targetSets }} × {{ shortGoal(item.targetReps) }}
              </button>
              <button type="button" class="drop" :aria-label="`Tirar ${item.name}`" @click="drop(i)">
                ✕
              </button>
            </div>
            <div v-if="editing === i" class="tp-pair goals">
              <PhoneAcademyCount
                v-model="item.targetSets"
                label="Séries"
                bare
                :min="1"
                :max="12"
                :unit="item.targetSets === 1 ? ' série' : ' séries'"
              />
              <PhoneTrainingSelect
                v-model="item.targetReps"
                :options="goalsFor(item)"
                label="Repetições"
              />
            </div>
          </li>
        </ul>
      </template>
      <button v-if="planned.length < 20" type="button" class="tp-dash" @click="picking = true">
        + Exercício do catálogo
      </button>

      <PhoneTrainingRest v-if="advice && !advice.ok" :advice="advice" @move="(key) => (day = key)" />
      <p class="lf-small">
        {{ worked ? `Trabalha ${worked}. ` : '' }}O app acha a hora livre na sua rotina.
      </p>
      <p v-if="failed && !busy && error" class="lf-notice is-error" role="alert">{{ error }}</p>
      <div class="lf-row">
        <button type="button" class="lf-plain" @click="leave">Cancelar</button>
        <button type="submit" class="lf-go" :disabled="busy || !title.trim()">
          {{ busy ? 'Marcando…' : `Marcar ${onDay(day)}` }}
        </button>
      </div>
    </form>

    <PhoneWorkoutPick
      v-if="picking"
      title="Qual exercício?"
      :options="options"
      empty="O catálogo está vazio. Cadastre na página Exercícios."
      @close="picking = false"
      @pick="add"
    />
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademyCount from '~/features/academy/components/PhoneAcademyCount.vue';
import { catalogOptions, type PickOption } from '../phoneTraining';
import {
  muscleText,
  onDay,
  REP_GOALS,
  restAdvice,
  shortGoal,
  type WeekDay,
} from '../phoneTrainingPages';
import {
  SESSION_KIND_LABELS,
  type ExerciseItem,
  type PlannedExercise,
  type TrainingSessionKind,
  type TrainingWeekIntensity,
} from '../training.types';
import PhoneTrainingDays from './PhoneTrainingDays.vue';
import PhoneTrainingRest from './PhoneTrainingRest.vue';
import PhoneTrainingSelect from './PhoneTrainingSelect.vue';
import PhoneWorkoutPick from './PhoneWorkoutPick.vue';

const props = defineProps<{
  date: string;
  days: WeekDay[];
  exercises: ExerciseItem[];
  intensity: TrainingWeekIntensity;
  busy: boolean;
  error: string | null;
  save: (payload: Record<string, unknown>) => Promise<unknown>;
}>();
const emit = defineEmits<{ close: [] }>();

const KINDS = Object.entries(SESSION_KIND_LABELS).map(([id, label]) => ({
  id: id as TrainingSessionKind,
  label,
}));
const MINUTES = [20, 30, 40, 45, 50, 60, 75, 90, 120].map((n) => ({ id: `${n}`, label: `${n} min` }));

const title = ref('');
const day = ref(props.date);
const kind = ref<TrainingSessionKind>('strength');
const minutes = ref('60');
const planned = ref<PlannedExercise[]>([]);

const picking = ref(false);
const editing = ref(-1);
const options = computed(() =>
  catalogOptions(props.exercises).filter((o) => !planned.value.some((p) => p.exerciseId === o.id)),
);
function add(option: PickOption) {
  picking.value = false;
  const item = props.exercises.find((e) => e.id === option.id);
  if (!item) return;
  planned.value.push({
    exerciseId: item.id,
    name: item.name,
    muscleGroup: item.muscleGroup,
    targetSets: item.isCardio ? 1 : 3,
    targetReps: item.isCardio ? '30 min' : '8-12',
    targetRpe: 7.5,
    restSeconds: 90,
    notes: '',
  });
}
function drop(at: number) {
  planned.value.splice(at, 1);
  editing.value = -1;
}
const goalsFor = (item: PlannedExercise) =>
  REP_GOALS.filter((goal) => goal.endsWith('min') === (item.muscleGroup === 'cardio')).map((goal) => ({
    id: goal as string,
    label: shortGoal(goal),
  }));

const muscles = computed(() => [...new Set(planned.value.map((item) => item.muscleGroup))]);
const worked = computed(() => muscleText(muscles.value));
const advice = computed(() =>
  restAdvice(
    { date: day.value, kind: kind.value, intensity: props.intensity, muscleGroups: muscles.value },
    props.days.flatMap((d) => d.sessions),
    props.days,
  ),
);

const failed = ref(false);
async function submit() {
  if (props.busy || !title.value.trim()) return;
  failed.value = false;
  const saved = await props.save({
    title: title.value.trim(),
    date: day.value,
    kind: kind.value,
    durationMinutes: Number(minutes.value),
    muscleGroups: muscles.value,
    plannedExercises: planned.value,
  });
  if (saved) emit('close');
  else failed.value = true;
}

async function leave() {
  if (picking.value) return;
  const sure =
    !(title.value.trim() || planned.value.length) ||
    (await askConfirm({
      title: 'Sair sem marcar?',
      message: 'O que você montou neste treino se perde.',
      confirmText: 'Sair',
      cancelText: 'Continuar aqui',
      danger: true,
    }));
  if (sure) emit('close');
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 10px;
  min-width: 0;
}

.exercise {
  display: flex;
  align-items: center;
  font-size: 0.84rem;
  font-weight: 500;
  line-height: 1.25;
}

.exercise span {
  flex: 1;
  min-width: 0;
}

.goal {
  padding: 0 8px;
  color: #7a2416;
  font: 700 0.84rem var(--font-guild-body);
  text-decoration: underline dotted #b9935a;
  text-underline-offset: 4px;
}

.drop {
  width: 40px;
  margin-right: -8px;
  color: #8a5f2c;
  text-align: center;
}

.goals {
  padding-bottom: 9px;
}
</style>
