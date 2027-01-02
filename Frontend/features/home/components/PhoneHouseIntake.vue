<!--
  O que comi no celular: as faixas do dia em barras, as refeições (registrar com um toque) e o que foi comido por fora do
  cardápio. No modo sem números, ficam só os pratos.
-->
<template>
  <PhoneAcademyPage
    title="O que comi"
    :sub="
      dayLogs.length
        ? plural(dayLogs.length, 'refeição registrada', 'refeições registradas')
        : 'Nada registrado'
    "
    art="house-intake"
    back-label="Voltar à Casa"
    @close="$emit('close')"
  >
    <div class="tp-nav">
      <button type="button" aria-label="Dia anterior" :disabled="busy" @click="step(-1)">‹</button>
      <p>
        <strong>{{ dayTitle(selectedDate, today) }}</strong>
        <span class="lf-small">{{ mode }}</span>
      </p>
      <button
        type="button"
        aria-label="Próximo dia"
        :disabled="busy || selectedDate >= today"
        @click="step(1)"
      >
        ›
      </button>
    </div>

    <p v-if="numberless" class="lf-notice">
      Modo sem números: aqui ficam só os pratos. Você muda isso no Perfil.
    </p>
    <PhoneMacroBars v-else-if="summary" :summary="summary" />

    <h3 class="lf-heading">Refeições</h3>
    <ul class="hp-meals">
      <li v-for="row in rows" :key="row.id">
        <template v-if="row.kind === 'slot'">
          <button type="button" class="hp-meal" @click="mealId = row.slot.id">
            <PhoneMealPlate
              :tone="plateTone(row.slot)"
              :food="row.log ? (foodOf(row.log.title) ?? plateFood(row.slot)) : plateFood(row.slot)"
              :bolt="row.slot.activeChoice === 'planB'"
            />
            <span>
              <strong>{{ row.log?.title || mealOf(row.slot) || shortLabel(row.slot.label) }}</strong>
              <small>{{ line(row.slot, row.log) }}</small>
            </span>
            <em v-if="row.log">
              <b v-if="!numberless">{{ numberText(Math.round(row.log.totals.kcal)) }} kcal</b>›
            </em>
          </button>
          <button
            v-if="plateTone(row.slot) === 'planned'"
            type="button"
            class="lf-go"
            :aria-label="`Comi: ${mealOf(row.slot)}`"
            :disabled="busy"
            @click="ate(row.slot)"
          >
            Comi
          </button>
          <button
            v-else-if="plateTone(row.slot) === 'empty'"
            type="button"
            class="lf-plain"
            :aria-label="`Escolher: ${row.slot.label}`"
            @click="mealId = row.slot.id"
          >
            Escolher
          </button>
        </template>
        <button v-else type="button" class="hp-meal" @click="logId = row.log.id">
          <PhoneMealPlate tone="done" :food="foodOf(row.log.title) ?? 'snack'" />
          <span>
            <strong>{{ row.log.title }}</strong>
            <small>Fora do cardápio · {{ portionText(row.log.portionMultiplier) }}</small>
          </span>
          <em>
            <b v-if="!numberless">{{ numberText(Math.round(row.log.totals.kcal)) }} kcal</b>›
          </em>
        </button>
      </li>
    </ul>

    <template #foot>
      <div class="lf-row">
        <button type="button" class="lf-go" @click="entry = true">+ Registrar alimento</button>
        <button type="button" class="lf-plain" :disabled="!weeklyMicros" @click="week = true">
          Semana
        </button>
      </div>
    </template>

    <PhoneMealFlow
      v-if="mealId"
      :key="mealId"
      :kitchen="kitchen"
      :intake="intake"
      :slot-id="mealId"
      :today="today"
      @close="mealId = ''"
    />
    <PhoneMealLog
      v-if="openLog"
      :log="openLog"
      :intake="intake"
      :numberless="numberless"
      @close="logId = ''"
    />
    <PhoneFoodEntry v-if="entry" :intake="intake" :numberless="numberless" @close="entry = false" />
    <PhoneIntakeWeek
      v-if="week && weeklyMicros"
      :week="weeklyMicros"
      :numberless="numberless"
      @close="week = false"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { hourText } from '~/features/training/phoneTraining';
import { plural } from '~/features/training/phoneTrainingPages';
import type { useKitchen } from '../composables/useKitchen';
import { mondayOf, type useNutritionIntake } from '../composables/useNutritionIntake';
import { shiftDateKey, todayDateKeyLocal, type MealLogItem, type MealPlanSlot } from '../kitchen.types';
import { dayTitle, macroBars, mealRows, numberText, portionText } from '../phoneHousePages';
import { daySlots, foodOf, mealOf, plateFood, plateTone, shortLabel } from '../phoneKitchen';
import PhoneFoodEntry from './PhoneFoodEntry.vue';
import PhoneIntakeWeek from './PhoneIntakeWeek.vue';
import PhoneMacroBars from './PhoneMacroBars.vue';
import PhoneMealFlow from './PhoneMealFlow.vue';
import PhoneMealLog from './PhoneMealLog.vue';
import PhoneMealPlate from './PhoneMealPlate.vue';
import './PhoneHousePages.css';

// a Casa entrega as mesmas peças a todas as páginas; as que esta não usa não viram atributo do HTML
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  kitchen: ReturnType<typeof useKitchen>;
  intake: ReturnType<typeof useNutritionIntake>;
}>();
defineEmits<{ close: [] }>();
const { weekPlan, profile, loadWeek } = props.kitchen;
const { selectedDate, dayLogs, dailySummary, weeklyMicros, loadDayData, logFromPlannedSlot } =
  props.intake;

const today = todayDateKeyLocal();
const busy = computed(() => props.kitchen.busy.value || props.intake.busy.value);
const numberless = computed(() => profile.value?.numberlessMode === true);
const summary = computed(() =>
  dailySummary.value?.date === selectedDate.value ? dailySummary.value : null,
);
const mode = computed(() => {
  const known = summary.value;
  if (!known) return 'Buscando o dia…';
  if (known.dayMode !== 'default')
    return known.dayMode === 'training' ? 'Dia de treino' : 'Dia de descanso';
  if (numberless.value) return 'Registro do dia';
  return macroBars(known.comparison).some((bar) => bar.band)
    ? 'Faixas de todo dia'
    : 'Sem metas em faixas';
});
const rows = computed(() => mealRows(daySlots(weekPlan.value, selectedDate.value), dayLogs.value));

/** o dia e a semana do cardápio andam juntos */
async function show(date: string) {
  const monday = mondayOf(date);
  await Promise.all([
    loadDayData(date),
    weekPlan.value && weekPlan.value.weekStart !== monday ? loadWeek(monday) : undefined,
  ]);
}
const step = (by: number) => show(shiftDateKey(selectedDate.value, by));
onMounted(() => show(today));

function line(slot: MealPlanSlot, log: MealLogItem | null): string {
  const label = shortLabel(slot.label);
  if (log) return `${label} · ${portionText(log.portionMultiplier)}`;
  const tone = plateTone(slot);
  if (tone === 'empty') return 'Nada escolhido ainda';
  if (tone === 'planned') return `${label} · ${hourText(slot.plannedMinute)}`;
  return `${label} · ${tone === 'done' ? 'comido' : 'mudei o plano'}`;
}

async function ate(slot: MealPlanSlot) {
  await logFromPlannedSlot(slot.id, weekPlan.value!.weekStart, 1);
}

const mealId = ref('');
const logId = ref('');
const openLog = computed(() => dayLogs.value.find((log) => log.id === logId.value));
const entry = ref(false);
const week = ref(false);
</script>
