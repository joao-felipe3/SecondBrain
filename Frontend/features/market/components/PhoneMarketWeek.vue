<!-- A semana das compras e do dia de cozinhar, com as setas. -->
<template>
  <div class="tp-nav">
    <button type="button" aria-label="Semana anterior" :disabled="loading" @click="step(-1)">‹</button>
    <p>
      <strong>{{ weekRange(weekStart) }}</strong>
      <span v-if="near" class="lf-small">{{ near }}</span>
    </p>
    <button type="button" aria-label="Próxima semana" :disabled="loading" @click="step(1)">›</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { todayMondayKey } from '~/features/home/kitchen.types';
import '~/features/training/components/PhoneTrainingPages.css';
import { weekRange } from '~/features/training/phoneTrainingPages';
import type { useMarketMarks } from '../composables/useMarketMarks';
import type { useMarketPrep } from '../composables/useMarketPrep';
import { weekName } from '../phoneMarket';

const props = defineProps<{
  market: ReturnType<typeof useMarketPrep>;
  marks: ReturnType<typeof useMarketMarks>;
}>();
const { weekStart, loading, stepWeek } = props.market;
const near = computed(() => weekName(weekStart.value, todayMondayKey()));
// os vistos em andamento são da semana atual: a troca espera por eles
const step = (weeks: number) => props.marks.enqueue(() => stepWeek(weeks));
</script>
