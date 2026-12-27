<template>
  <!-- Um vital: quanto está, para onde vai e a semana. O clique mostra embaixo por que ele mudou. -->
  <button
    type="button"
    class="vital"
    :class="{ 'is-selected': selected, 'is-off': !vital.enabled }"
    :style="{ '--vital': `var(--vital-${vital.vital})` }"
    :data-vital="vital.vital"
    :aria-pressed="selected"
    aria-controls="hero-vital-detail"
    @click="emit('select')"
  >
    <span class="facts">
      <span class="name">
        <span aria-hidden="true">{{ info.icon }}</span> {{ info.name }}
      </span>
      <template v-if="vital.enabled">
        <span class="amount">
          <span class="value"
            >{{ vital.value }}<small>/{{ vital.max }}</small></span
          >
          <span v-if="LEVEL_LABELS[vital.level]" class="level" :class="`is-${vital.level}`">
            {{ LEVEL_LABELS[vital.level] }}
          </span>
        </span>
        <span class="trend">{{ hovered ?? trend }}</span>
      </template>
      <span v-else class="trend">Desligada</span>
    </span>
    <span v-if="vital.enabled" class="chart">
      <HeroWeekChart :days="days" :max="vital.max" @hover="hovered = $event" />
    </span>
  </button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import HeroWeekChart, { type WeekDay } from '~/features/hero/components/HeroWeekChart.vue';
import { dayToDate } from '~/composables/utils/dayKeys';
import { LEVEL_LABELS, VITAL_INFO, trendSummary, type VitalView } from '~/composables/utils/vitals';
import { shortDay } from '~/composables/utils/waiting';

const props = defineProps<{ vital: VitalView; selected: boolean }>();
const emit = defineEmits<{ select: [] }>();

const info = computed(() => VITAL_INFO[props.vital.vital]);
const trend = computed(() =>
  props.vital.estimated ? 'valor de partida' : trendSummary(props.vital.trend),
);
const hovered = ref<string | null>(null);

const weekday = (day: string) =>
  dayToDate(day).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
const days = computed<WeekDay[]>(() =>
  props.vital.trend.map(({ day, value }) => ({
    key: day,
    value,
    text: `${weekday(day)} ${shortDay(day)}: ${value === null ? 'sem registro' : Math.round(value)}`,
  })),
);
</script>

<style scoped>
.vital {
  display: grid;
  grid-template-columns: minmax(8.5rem, 1fr) minmax(0, 9.5rem);
  gap: 0.75rem;
  align-items: stretch;
  min-width: 0;
  padding: 0.7rem 0.85rem;
  font: inherit;
  text-align: left;
  color: var(--ink);
  background: var(--slip);
  border: 1px solid var(--line);
  border-radius: 10px;
  cursor: pointer;
}

.vital:hover {
  background: rgba(255, 249, 232, 0.95);
}

.vital.is-selected {
  background: #fff9e8;
  border-color: var(--vital);
  box-shadow: 0 0 0 1px var(--vital);
}

.vital.is-off {
  grid-template-columns: minmax(0, 1fr);
}

.vital:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: 2px;
}

.facts {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.name {
  font-size: 0.95rem;
  font-weight: 600;
}

.amount {
  display: flex;
  align-items: center;
  gap: 0.5rem;
}

.level {
  padding: 0.05rem 0.45rem;
  font-size: 0.72rem;
  font-weight: 400;
  border: 1px solid currentColor;
  border-radius: 999px;
}
.level.is-low {
  color: hsl(28, 85%, 26%);
}
.level.is-critical {
  font-weight: 600;
  color: hsl(4, 70%, 32%);
}

.value {
  font-size: 1.6rem;
  font-weight: 600;
  line-height: 1.25;
  font-variant-numeric: tabular-nums;
}

.value small {
  font-size: 0.85rem;
  font-weight: 400;
  color: var(--ink-soft);
}

.trend {
  font-size: 0.8rem;
  line-height: 1.35;
  color: var(--ink-soft);
}

.chart {
  display: block;
  min-height: 3.6rem;
}

html.is-phone .vital {
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
</style>
