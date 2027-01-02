<!--
  A revisão da semana no celular: o que atrapalhou, o que funcionou e um ajuste só. A comida perto do treino, as medidas e
  os ajustes anteriores ficam cada um na sua folha.
-->
<template>
  <PhoneAcademyPage
    title="Revisão"
    :sub="`Semana de ${weekRange(week)}`"
    art="house-review"
    back-label="Voltar à Casa"
    @close="$emit('close')"
  >
    <form class="form" @submit.prevent="save">
      <fieldset class="lf-field">
        <legend>O que atrapalhou?</legend>
        <div class="blockers">
          <button
            v-for="item in BLOCKERS"
            :key="item.id"
            type="button"
            :aria-pressed="blockers.includes(item.id)"
            @click="toggle(item.id)"
          >
            {{ item.label }}
          </button>
        </div>
      </fieldset>
      <label class="lf-field">
        O que funcionou? Pode pular.
        <textarea
          v-model="worked"
          class="lf-input"
          maxlength="400"
          placeholder="Ex.: as marmitas de domingo"
        />
      </label>
      <label class="lf-field">
        Um ajuste para a próxima semana
        <textarea
          v-model="adjustment"
          class="lf-input"
          maxlength="300"
          placeholder="Ex.: lanche pronto na mochila"
        />
      </label>
      <button type="submit" class="lf-go" :disabled="busy || !adjustment.trim()">
        {{ saved ? 'Guardar mudanças' : 'Guardar revisão' }}
      </button>
    </form>

    <h3 class="lf-heading">Também aqui</h3>
    <button type="button" class="hp-line" :disabled="!cycleSync" @click="sheet = 'training'">
      <PhoneHouseMedal name="cauldron" />
      <span>
        <strong>Comida e treino</strong><small>{{ trainingLine }}</small>
      </span>
      <i aria-hidden="true">›</i>
    </button>
    <button v-if="!numberless" type="button" class="hp-line" @click="sheet = 'measures'">
      <PhoneHouseMedal name="scales" />
      <span>
        <strong>Medidas</strong><small>{{ measuresLine }}</small>
      </span>
      <i aria-hidden="true">›</i>
    </button>
    <button type="button" class="hp-line" @click="sheet = 'past'">
      <PhoneHouseMedal name="book" />
      <span>
        <strong>Ajustes anteriores</strong>
        <small class="one-line">{{
          past[0] ? `Último: ${past[0].oneAdjustment}` : 'Nenhum ainda'
        }}</small>
      </span>
      <i aria-hidden="true">›</i>
    </button>

    <PhoneReviewTraining
      v-if="sheet === 'training' && !fixing"
      :sync="cycleSync!"
      :impact="dayImpact"
      :busy="busy"
      :plan="weekPlan"
      @close="sheet = ''"
      @fix="fix"
      @rest="(date) => markRestDayDone(date).then((done) => done && (sheet = ''))"
    />
    <PhoneMealFlow
      v-if="fixing"
      :key="fixing.id"
      :kitchen="kitchen"
      :intake="intake"
      :slot-id="fixing.id"
      :start="fixing.view"
      :today="today"
      @close="fixed"
    />
    <PhoneReviewMeasures v-if="sheet === 'measures'" :review="review" @close="sheet = ''" />
    <PhoneReviewPast
      v-if="sheet === 'past'"
      :reviews="weeklyReviews"
      :week="week"
      @close="sheet = ''"
      @open="openWeek"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { weekRange } from '~/features/training/phoneTrainingPages';
import type { useHealthReview } from '../composables/useHealthReview';
import type { useKitchen } from '../composables/useKitchen';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import {
  TREND_DIRECTION_LABELS,
  type PeriWorkoutMealHint,
  type WeeklyHealthBlocker,
} from '../health-review.types';
import { todayDateKeyLocal, todayMondayKey } from '../kitchen.types';
import { BLOCKERS, missingMeal, slotForHint } from '../phoneHousePages';
import { plateTone } from '../phoneKitchen';
import PhoneHouseMedal from './PhoneHouseMedal.vue';
import PhoneMealFlow, { type MealView } from './PhoneMealFlow.vue';
import PhoneReviewMeasures from './PhoneReviewMeasures.vue';
import PhoneReviewPast from './PhoneReviewPast.vue';
import PhoneReviewTraining from './PhoneReviewTraining.vue';
import './PhoneHousePages.css';

const props = defineProps<{
  kitchen: ReturnType<typeof useKitchen>;
  intake: ReturnType<typeof useNutritionIntake>;
  review: ReturnType<typeof useHealthReview>;
}>();
defineEmits<{ close: [] }>();
const { weekPlan, profile, loadWeek } = props.kitchen;
const {
  cycleSync,
  dayImpact,
  weeklyReviews,
  measurements,
  busy,
  loadReviewHub,
  saveWeeklyReview,
  markRestDayDone,
} = props.review;

const today = todayDateKeyLocal();
const numberless = computed(() => profile.value?.numberlessMode === true);
const week = ref(todayMondayKey());
onMounted(() => loadReviewHub(todayMondayKey(), today));

// ---------- a revisão da semana aberta
const blockers = ref<WeeklyHealthBlocker[]>([]);
const worked = ref('');
const adjustment = ref('');
const saved = computed(() => weeklyReviews.value.find((item) => item.weekStart === week.value));
const past = computed(() => weeklyReviews.value.filter((item) => item.weekStart !== week.value));
// pela data de quando foi guardada: buscar a lista de novo não apaga o que está sendo escrito
watch(
  [week, () => saved.value?.completedAt],
  () => {
    blockers.value = [...(saved.value?.blockers ?? [])];
    worked.value = saved.value?.whatWorked ?? '';
    adjustment.value = saved.value?.oneAdjustment ?? '';
  },
  { immediate: true },
);
function toggle(id: WeeklyHealthBlocker) {
  blockers.value = blockers.value.includes(id)
    ? blockers.value.filter((item) => item !== id)
    : [...blockers.value, id];
}
async function save() {
  if (!adjustment.value.trim()) return;
  await saveWeeklyReview(week.value, {
    blockers: blockers.value,
    whatWorked: worked.value.trim(),
    oneAdjustment: adjustment.value.trim(),
  });
}

// ---------- as folhas
const sheet = ref<'' | 'training' | 'measures' | 'past'>('');
function openWeek(next: string) {
  week.value = next;
  sheet.value = '';
}

const trainingLine = computed(() => {
  const sync = cycleSync.value;
  if (!sync) return busy.value ? 'Buscando…' : 'Não abriu. Volte e tente de novo';
  const missing = sync.periWorkoutHints.filter(missingMeal).length;
  if (missing)
    return missing === 1 ? '1 treino sem comida perto' : `${missing} treinos sem comida perto`;
  const { level, extraPortions } = sync.prepRecommendation;
  if (level === 'boost') return `Cozinhe ${extraPortions} porções a mais`;
  return level === 'deload' ? 'Semana leve no treino' : 'Tudo certo nesta semana';
});
const measuresLine = computed(() => {
  const trend = measurements.value?.trends.find((item) => item.sampleCount > 0);
  return trend
    ? `Opcional · ${trend.label.toLowerCase()}: ${TREND_DIRECTION_LABELS[trend.direction].toLowerCase()}`
    : 'Opcional. Nenhuma ainda';
});

const fixing = ref<{ id: string; view: MealView } | null>(null);
async function fix(hint: PeriWorkoutMealHint) {
  if (weekPlan.value?.weekStart !== todayMondayKey()) await loadWeek(todayMondayKey());
  const slot = slotForHint(hint, weekPlan.value);
  if (slot) fixing.value = { id: slot.id, view: plateTone(slot) === 'empty' ? 'pick' : 'settings' };
}
function fixed() {
  fixing.value = null;
  void loadReviewHub(todayMondayKey(), today);
}
</script>

<style scoped>
.form {
  display: grid;
  gap: 10px;
}

fieldset {
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 4px;
  padding: 0;
}

.blockers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 7px;
}

.blockers button {
  min-height: 45px;
  padding: 0 8px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6b3a12;
  font: 600 0.79rem/1.2 var(--font-guild-body);
  text-align: center;
}

.blockers [aria-pressed='true'] {
  border-color: #e5b65c;
  background: linear-gradient(#9a3524, #6d2014);
  color: #fdeec6;
}

textarea.lf-input {
  min-height: 46px;
  max-height: 16dvh;
  font-size: 0.92rem;
}

.one-line {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 1;
  line-clamp: 1;
}

@media (max-height: 780px) {
  .form {
    gap: 7px;
  }

  .blockers {
    gap: 5px;
  }
}
</style>
