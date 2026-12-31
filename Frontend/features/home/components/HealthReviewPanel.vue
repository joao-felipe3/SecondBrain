<template>
  <section class="kitchen-panel" aria-label="Revisão semanal, ciclo de treino e medidas opcionais">
    <div class="profile-form">
      <CycleSyncCard
        :cycle-sync="cycleSync"
        :day-impact="dayImpact"
        :busy="busy"
        @confirm-rest-day="emit('confirm-rest-day', $event)"
      />

      <WeeklyHealthReviewCard
        :week-start="weekStart"
        :reviews="reviews"
        :busy="busy"
        @save-review="(ws, payload) => emit('save-review', ws, payload)"
      />

      <BodyMeasurementsCard
        :overview="measurements"
        :numberless-mode="numberlessMode"
        :busy="busy"
        @add-measurement="emit('add-measurement', $event)"
        @delete-measurement="emit('delete-measurement', $event)"
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import type {
  BodyMeasurementsOverview,
  CycleMealSync,
  TrainingDayImpact,
  WeeklyHealthReview,
} from '../health-review.types';
import type { CreateMeasurementPayload, SaveWeeklyReviewPayload } from '../composables/useHealthReview';
import BodyMeasurementsCard from './BodyMeasurementsCard.vue';
import CycleSyncCard from './CycleSyncCard.vue';
import WeeklyHealthReviewCard from './WeeklyHealthReviewCard.vue';

defineProps<{
  weekStart: string;
  cycleSync: CycleMealSync | null;
  dayImpact: TrainingDayImpact | null;
  reviews: WeeklyHealthReview[];
  measurements: BodyMeasurementsOverview | null;
  numberlessMode: boolean;
  busy: boolean;
}>();

const emit = defineEmits<{
  'save-review': [weekStart: string, payload: SaveWeeklyReviewPayload];
  'add-measurement': [payload: CreateMeasurementPayload];
  'delete-measurement': [id: string];
  'confirm-rest-day': [date: string];
}>();
</script>
