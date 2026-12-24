<template>
  <button v-if="weekFit?.proposals.length" type="button" @click="emit('open')">
    A semana ficou apertada. Ver ajustes
  </button>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue';
import { cyclePlanVersion } from '~/composables/useCyclePlan';
import { useSettings } from '~/composables/useSettings';
import { useWeekFit } from '~/composables/useWeekFit';
import { useTaskStore } from '~/stores/task';

const emit = defineEmits<{ open: [] }>();
const { weekFit, load } = useWeekFit();
const taskStore = useTaskStore();
const { effective, ensureSettings } = useSettings();

/** Várias mudanças seguidas pedem a conta uma vez só. */
const WAIT_MS = 800;
let timer: ReturnType<typeof setTimeout> | undefined;
watch(
  () => [
    taskStore.tasks,
    taskStore.tasks.length,
    cyclePlanVersion.value,
    effective.value.dailyCapacityMinutes,
    effective.value.mutedSuggestions?.includes('week-adjust'),
  ],
  () => {
    clearTimeout(timer);
    timer = setTimeout(() => void load(), WAIT_MS);
  },
);
onMounted(async () => {
  await ensureSettings();
  void load();
});
onBeforeUnmount(() => clearTimeout(timer));
</script>
