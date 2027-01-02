<!-- Os ajustes das outras semanas. Tocar em um abre a revisão daquela semana. -->
<template>
  <PhoneAcademyBottom title="Ajustes anteriores" @close="$emit('close')">
    <button v-if="!hasLast" type="button" class="lf-plain" @click="$emit('open', last)">
      Revisar a semana passada
    </button>
    <ul v-if="others.length" class="past">
      <li v-for="item in others" :key="item.id">
        <button type="button" class="tp-row" @click="$emit('open', item.weekStart)">
          <PhoneHouseMedal name="scales" />
          <span>
            <strong>{{ item.oneAdjustment }}</strong>
            <span class="lf-small">{{
              item.weekStart === thisWeek ? 'Esta semana' : weekRange(item.weekStart)
            }}</span>
          </span>
          <span class="tp-go" aria-hidden="true">›</span>
        </button>
      </li>
    </ul>
    <p v-else class="lf-text">O ajuste que você escolher em cada semana fica guardado aqui.</p>
    <button v-if="week !== thisWeek" type="button" class="lf-plain" @click="$emit('open', thisWeek)">
      Voltar a esta semana
    </button>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import { weekRange } from '~/features/training/phoneTrainingPages';
import type { WeeklyHealthReview } from '../health-review.types';
import { shiftDateKey, todayMondayKey } from '../kitchen.types';
import PhoneHouseMedal from './PhoneHouseMedal.vue';

const props = defineProps<{ reviews: WeeklyHealthReview[]; week: string }>();
defineEmits<{ close: []; open: [week: string] }>();

const thisWeek = todayMondayKey();
const last = shiftDateKey(thisWeek, -7);
const others = computed(() => props.reviews.filter((item) => item.weekStart !== props.week));
const hasLast = computed(
  () => props.week === last || props.reviews.some((item) => item.weekStart === last),
);
</script>

<style scoped>
.past {
  --medal: 32px;
  max-height: 52dvh;
  overflow-y: auto;
  scrollbar-width: none;
}

.past li {
  border-bottom: 1px solid #d3b27a88;
}

.past .tp-row {
  min-height: 54px;
}

.past .medal {
  margin-left: 4px;
}
</style>
