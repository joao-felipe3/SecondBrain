<!-- Os sete dias da semana lado a lado, para marcar ou mudar o dia de um treino. -->
<template>
  <div class="tp-days" role="group" :aria-label="label">
    <button
      v-for="day in days"
      :key="day.key"
      type="button"
      :aria-pressed="day.key === modelValue"
      :aria-label="`${day.name}, dia ${day.number}`"
      :disabled="disabled || (day.past && day.key !== modelValue && !anyDay)"
      @click="day.key !== modelValue && $emit('update:modelValue', day.key)"
    >
      {{ day.letter }}<b>{{ day.number }}</b>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { WeekDay } from '../phoneTrainingPages';

defineProps<{
  modelValue: string;
  days: WeekDay[];
  label: string;
  /** os dias que já passaram também valem (um treino novo pode ser de ontem) */
  anyDay?: boolean;
  disabled?: boolean;
}>();
defineEmits<{ 'update:modelValue': [key: string] }>();
</script>

<style scoped>
.tp-days {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 5px;
}

button {
  height: 50px;
  border: 1.25px solid #a67e48;
  border-radius: 10px;
  background: #fffaf0;
  color: #6d4c2c;
  font: 500 0.7rem/1.25 var(--font-guild-body);
  text-align: center;
}

button:disabled {
  opacity: 0.45;
}

b {
  display: block;
  color: #3a2412;
  font-size: 0.88rem;
}

[aria-pressed='true'] b {
  color: inherit;
}
</style>
