<template>
  <!--
    Sete dias em colunas: hoje na cor cheia, os outros mais claros, e um traço no dia sem registro. O valor de cada dia
    aparece ao passar o mouse (`hover`: quem monta mostra o texto) e vai inteiro para o leitor de tela.
  -->
  <span class="week" role="img" :aria-label="summary" @pointerleave="emit('hover', null)">
    <span
      v-for="(day, index) in days"
      :key="day.key"
      class="day"
      :class="{ 'is-today': index === days.length - 1 }"
      @pointerenter="emit('hover', day.text)"
    >
      <span class="plot">
        <i
          :class="{ 'is-unknown': day.value === null }"
          :style="{ height: day.value === null ? '2px' : `${Math.max(6, percentOf(day.value, max))}%` }"
        ></i>
      </span>
      <span v-if="day.name" class="day-name">{{ day.name }}</span>
    </span>
  </span>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { percentOf } from '~/composables/utils/vitals';

export interface WeekDay {
  key: string | number;
  value: number | null;
  /** "seg 22/12: 64" */
  text: string;
  /** O nome embaixo da coluna, quando há espaço para ele. */
  name?: string;
}

const props = withDefaults(defineProps<{ days: WeekDay[]; max?: number }>(), { max: 100 });
/** O texto do dia sob o mouse; `null` ao sair do gráfico. */
const emit = defineEmits<{ hover: [text: string | null] }>();

const summary = computed(() => `Últimos 7 dias: ${props.days.map((d) => d.text).join(', ')}`);
</script>

<style scoped>
.week {
  display: flex;
  height: 100%;
}

/* a coluna inteira responde ao mouse, não só a parte pintada */
.day {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: stretch;
  min-width: 0;
}

.plot {
  display: flex;
  flex: 1;
  align-items: flex-end;
  justify-content: center;
  min-height: 0;
  padding: 0 2px;
  border-bottom: 1px solid var(--line);
}

.plot i {
  width: 100%;
  max-width: 1.5rem;
  background: color-mix(in srgb, var(--vital) 48%, transparent);
  border-radius: 4px 4px 0 0;
}

.is-today .plot i {
  background: var(--vital);
}

.day:hover .plot i:not(.is-unknown) {
  background: color-mix(in srgb, var(--vital) 80%, #000);
}

.plot i.is-unknown {
  background: var(--ink-soft);
  border-radius: 0;
  opacity: 0.5;
}

.day-name {
  margin-top: 0.25rem;
  font-size: 0.78rem;
  text-align: center;
  color: var(--ink-soft);
}

.is-today .day-name {
  font-weight: 600;
  color: var(--ink);
}
</style>
