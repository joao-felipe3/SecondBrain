<!-- O aviso do descanso de 48 horas entre treinos do mesmo músculo, com um dia melhor quando existe. -->
<template>
  <div v-if="advice" class="tp-tip" role="status">
    <PhoneTrainingShield :tone="advice.ok ? 'done' : 'now'" />
    <span>{{ advice.text }}</span>
    <button
      v-if="advice.better"
      type="button"
      class="lf-plain"
      :disabled="busy"
      @click="$emit('move', advice.better)"
    >
      Pôr {{ onDay(advice.better) }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { onDay, type RestAdvice } from '../phoneTrainingPages';
import PhoneTrainingShield from './PhoneTrainingShield.vue';

defineProps<{ advice: RestAdvice | null; busy?: boolean }>();
defineEmits<{ move: [date: string] }>();
</script>

<style scoped>
.shield {
  width: 25px;
  height: 31px;
}
</style>
