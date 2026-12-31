<!-- Na tela do foco: avisa quando ele começa logo depois de um treino pesado (Fase 19, item 29). -->
<template>
  <TrainingDayLine :training="impact" :minute="minute" />
</template>

<script setup lang="ts">
import { onMounted, onScopeDispose, ref } from 'vue';
import { useApiFetch } from '~/composables/useApiFetch';
import type { TrainingDayView } from '~/composables/useDayPlan';
import { todayKey } from '~/composables/utils/dayKeys';
import TrainingDayLine from './TrainingDayLine.vue';

const { get } = useApiFetch();
const impact = ref<TrainingDayView | null>(null);
const minuteNow = () => new Date().getHours() * 60 + new Date().getMinutes();
const minute = ref(minuteNow());
const timer = setInterval(() => (minute.value = minuteNow()), 60_000);
onScopeDispose(() => clearInterval(timer));

onMounted(async () => {
  // sem resposta, o foco segue sem a linha: é só um aviso
  try {
    impact.value = await get<TrainingDayView>(`/training/day-impact?date=${todayKey()}`);
  } catch {
    impact.value = null;
  }
});
</script>
