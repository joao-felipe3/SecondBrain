<template>
  <button
    v-if="cyclePlan"
    type="button"
    class="cycle-line"
    :title="planLine(cyclePlan)"
    :aria-label="planLine(cyclePlan)"
    @click="emit('open')"
  >
    <span v-if="cyclePlan.over">{{ planLine(cyclePlan) }}</span>
    <template v-else>
      <span>Semana {{ cyclePlan.week }} de {{ cyclePlan.weeks }} ·&nbsp;</span>
      <span class="name">{{ sideName(cyclePlan.main) }}</span>
      <span>: {{ progressText(cyclePlan.main) }}</span>
      <span v-if="cyclePlan.recoveryToday">&nbsp;· Recuperação</span>
      <span v-else-if="cyclePlan.currentIntensity && cyclePlan.currentIntensity !== 'medium'">
        &nbsp;· {{ INTENSITY_SHORT[cyclePlan.currentIntensity] }}
      </span>
    </template>
  </button>
</template>

<script setup lang="ts">
import { onMounted } from 'vue';
import { cyclePlan, loadCyclePlan } from '~/composables/useCyclePlan';
import { INTENSITY_SHORT, planLine, progressText, sideName } from '~/features/mirror/utils/cyclePlan';

const emit = defineEmits<{ open: [] }>();
onMounted(() => void loadCyclePlan());
</script>

<style scoped>
/* uma linha só: o nome comprido encolhe, a semana e as horas ficam */
.cycle-line {
  display: flex;
  align-items: center;
  max-width: 100%;
  white-space: nowrap;
}
.name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
