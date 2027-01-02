<!--
  O Cardápio no celular: a semana inteira numa grade de pratos, sem rolar. Tocar num prato abre a refeição; tocar no dia
  mostra os nomes, as horas e os lugares.
-->
<template>
  <PhoneAcademyPage
    title="Cardápio"
    :sub="planStatus(weekPlan)"
    art="house-plan"
    back-label="Voltar à Casa"
    @close="$emit('close')"
  >
    <div class="tp-nav">
      <button type="button" aria-label="Semana anterior" :disabled="busy" @click="stepWeek(-1)">
        ‹
      </button>
      <p>
        <strong>{{ weekRange(weekStart) }}</strong>
        <span class="lf-small">{{ weekLabel(null, weekStart, todayMondayKey()) }}</span>
      </p>
      <button type="button" aria-label="Próxima semana" :disabled="busy" @click="stepWeek(1)">›</button>
    </div>

    <div v-if="!grid.rows.length" class="lf-text">
      <p>{{ loading || busy ? 'Buscando o cardápio…' : 'O cardápio não abriu.' }}</p>
      <button v-if="!loading && !busy" type="button" class="lf-plain retry" @click="loadWeek(weekStart)">
        Tentar de novo
      </button>
    </div>
    <template v-else>
      <div class="week" :style="{ '--meals': grid.columns.length }">
        <div class="week-row week-head" aria-hidden="true">
          <span />
          <span v-for="column in grid.columns" :key="column.key">{{ column.label }}</span>
        </div>
        <div
          v-for="row in grid.rows"
          :key="row.date"
          class="week-row"
          :class="{ 'is-today': row.today }"
          role="group"
          :aria-label="dayTitle(row.date, today)"
        >
          <button type="button" class="week-day" @click="dayKey = row.date">
            {{ row.today ? 'Hoje' : DAY_SHORT(row.date) }}
            <small>
              {{ row.today ? `${DAY_SHORT(row.date).toLowerCase()} ` : ''
              }}{{ Number(row.date.slice(8)) }}
            </small>
          </button>
          <template v-for="(slot, i) in row.meals" :key="grid.columns[i]!.key">
            <button
              v-if="slot"
              type="button"
              class="week-meal"
              :aria-label="`${slot.label}: ${spoken(slot)}`"
              @click="mealId = slot.id"
            >
              <span v-if="row.past && plateTone(slot) === 'empty'" aria-hidden="true">–</span>
              <PhoneMealPlate
                v-else
                :tone="plateTone(slot)"
                :food="plateFood(slot)"
                :now="slot.id === current"
                :bolt="slot.activeChoice === 'planB'"
              />
            </button>
            <span v-else />
          </template>
        </div>
      </div>
      <p class="legend" aria-hidden="true">
        <span><PhoneMealPlate tone="done" food="soup" />comido</span>
        <span><PhoneMealPlate tone="planned" food="soup" bolt />Plano B</span>
        <span><PhoneMealPlate tone="empty" food="soup" />escolher</span>
      </p>
    </template>

    <template #foot>
      <div class="lf-row">
        <button type="button" class="lf-plain is-wide" :disabled="busy || !weekPlan" @click="repeat">
          Repetir a anterior
        </button>
        <button type="button" class="lf-plain is-wide" :disabled="!weekPlan" @click="options = true">
          Mais opções
        </button>
      </div>
    </template>

    <PhonePlanDay
      v-if="dayKey && !mealId"
      :date="dayKey"
      :today="today"
      :slots="daySlots(weekPlan, dayKey)"
      @close="dayKey = ''"
      @pick="mealId = $event"
    />
    <PhoneMealFlow
      v-if="mealId"
      :key="mealId"
      :kitchen="kitchen"
      :intake="intake"
      :slot-id="mealId"
      :today="today"
      @close="mealId = ''"
    />
    <PhonePlanOptions v-if="options" :kitchen="kitchen" @close="options = false" />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { weekLabel, weekRange } from '~/features/training/phoneTrainingPages';
import type { useKitchen } from '../composables/useKitchen';
import type { useNutritionIntake } from '../composables/useNutritionIntake';
import { todayDateKeyLocal, todayMondayKey, WEEKDAY_NAMES, type MealPlanSlot } from '../kitchen.types';
import { dayTitle, planGrid } from '../phoneHousePages';
import {
  currentSlot,
  daySlots,
  mealOf,
  minuteOf,
  planStatus,
  plateFood,
  plateTone,
} from '../phoneKitchen';
import PhoneMealFlow from './PhoneMealFlow.vue';
import PhoneMealPlate from './PhoneMealPlate.vue';
import PhonePlanDay from './PhonePlanDay.vue';
import PhonePlanOptions from './PhonePlanOptions.vue';

// a Casa entrega as mesmas peças a todas as páginas; as que esta não usa não viram atributo do HTML
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  kitchen: ReturnType<typeof useKitchen>;
  intake: ReturnType<typeof useNutritionIntake>;
}>();
defineEmits<{ close: [] }>();
const { weekPlan, weekStart, loading, busy, loadWeek, stepWeek, repeatPreviousWeek } = props.kitchen;

const today = todayDateKeyLocal();
const grid = computed(() => planGrid(weekPlan.value, today));
const current = computed(
  () => currentSlot(daySlots(weekPlan.value, today), minuteOf(new Date()))?.id ?? null,
);
const DAY_SHORT = (date: string) => WEEKDAY_NAMES[new Date(`${date}T12:00:00Z`).getUTCDay()]!;

function spoken(slot: MealPlanSlot): string {
  const tone = plateTone(slot);
  if (tone === 'empty') return 'escolher o prato';
  const name = mealOf(slot) || 'refeição';
  return { done: `${name}, comido`, skipped: `${name}, plano trocado`, planned: name }[tone];
}

const mealId = ref('');
const dayKey = ref('');
const options = ref(false);

async function repeat() {
  // repetir troca os pratos da semana: só pergunta quando há o que perder
  const chosen = weekPlan.value?.slots.some((slot) => mealOf(slot));
  const sure =
    !chosen ||
    (await askConfirm({
      title: 'Repetir a semana anterior?',
      message: 'Os pratos já escolhidos nesta semana dão lugar aos da semana anterior.',
      confirmText: 'Repetir',
    }));
  if (sure) await repeatPreviousWeek();
}
</script>

<style scoped>
.week {
  --cell: 58px;
  --plate: 48px;
  --plate-blank: transparent;
  --plate-rim: #a67e48;
  --plate-plus: #8a5f2c;
  --plate-steam: none;
  display: grid;
  gap: 4px;
}

.week-row {
  display: grid;
  grid-template-columns: 52px repeat(var(--meals), minmax(0, 1fr));
  align-items: center;
  box-sizing: border-box;
  border: 1.5px solid transparent;
  border-radius: 12px;
}

.week-row.is-today {
  border-color: #9a3524;
  background: #f8dfc9;
}

.week-head {
  color: #6d4c2c;
  font-size: 0.72rem;
  font-weight: 500;
  text-align: center;
}

.week-day {
  height: var(--cell);
  padding: 0 0 0 7px;
  color: #3a2412;
  font: 600 0.84rem/1.15 var(--font-guild-body);
  text-align: left;
}

.week-day small {
  display: block;
  color: #6d4c2c;
  font-size: 0.72rem;
  font-weight: 400;
}

.is-today .week-day {
  color: #8a2413;
}

.week-meal {
  display: grid;
  place-items: center;
  min-width: 0;
  height: var(--cell);
  padding: 0;
  color: #8a5f2c;
  font-size: 1.1rem;
}

.week-meal .plate {
  width: var(--plate);
  height: var(--plate);
}

.legend {
  --plate-blank: transparent;
  --plate-rim: #a67e48;
  --plate-plus: #8a5f2c;
  display: flex;
  justify-content: center;
  gap: 16px;
  color: #6d4c2c;
  font-size: 0.73rem;
}

.legend span {
  display: flex;
  gap: 5px;
  align-items: center;
}

.legend .plate {
  width: 23px;
  height: 23px;
}

.retry {
  width: 100%;
  margin-top: 12px;
}

@media (max-height: 780px) {
  .week {
    --cell: 44px;
    --plate: 37px;
    gap: 1px;
  }
}
</style>
