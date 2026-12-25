<!-- Que mês o resumo mostra: um para trás, um para a frente, do primeiro registro até o mês de agora. -->
<template>
  <div class="month-pager" role="group" aria-label="Mês">
    <button
      type="button"
      aria-label="Mês anterior"
      :disabled="!view.firstMonth || view.month <= view.firstMonth"
      @click="emit('pick', monthShift(view.month, -1))"
    >
      ‹
    </button>
    <strong role="status">{{ monthTitle(view.month) }}</strong>
    <button
      type="button"
      aria-label="Mês seguinte"
      :disabled="view.month >= view.thisMonth"
      @click="emit('pick', monthShift(view.month, 1))"
    >
      ›
    </button>
  </div>
</template>

<script setup lang="ts">
import { monthShift, monthTitle, type EvolutionMonthView } from '~/features/evolution/utils/month';

defineProps<{ view: EvolutionMonthView }>();
const emit = defineEmits<{ pick: [month: string] }>();
</script>

<style scoped>
.month-pager {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 100%;
}

.month-pager button {
  min-width: 44px;
  min-height: 44px;
  font-size: 1.5rem;
  line-height: 1;
}

.month-pager button:disabled {
  opacity: 0.35;
}

.month-pager button:focus-visible {
  outline: 3px solid #ffe19a;
  outline-offset: -3px;
}

strong {
  min-width: 10.5em;
  font-size: 1rem;
  font-weight: 600;
  text-align: center;
}
</style>
