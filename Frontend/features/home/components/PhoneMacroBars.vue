<!-- O que já foi comido no dia contra a faixa de cada macro. A faixa é só uma área na barra: passar dela não vira alerta. -->
<template>
  <div class="bars">
    <p v-for="bar in bars" :key="bar.key">
      <span>{{ bar.label }}</span>
      <i aria-hidden="true">
        <u v-if="bar.band" :style="{ left: `${bar.band.from}%`, right: `${100 - bar.band.to}%` }" />
        <s :style="{ width: `${bar.eaten}%` }" />
      </i>
      <em>
        <b>{{ bar.value }}</b> {{ bar.goal }}
      </em>
    </p>
    <p class="legend">
      <template v-if="bars.some((bar) => bar.band)">
        <i aria-hidden="true" />sua faixa do dia{{
          summary.prescribedBy ? `, definida por ${summary.prescribedBy}` : ''
        }}
      </template>
      <template v-else>Se quiser metas em faixas, elas ficam no Perfil.</template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { DailyNutritionSummary } from '../kitchen.types';
import { macroBars } from '../phoneHousePages';

const props = defineProps<{ summary: DailyNutritionSummary }>();
const bars = computed(() => macroBars(props.summary.comparison));
</script>

<style scoped>
.bars {
  --gap: 10px;
  display: grid;
  gap: var(--gap);
  padding: 11px 12px;
  border: 1.25px solid #c49a55;
  border-radius: 12px;
  background: #fffaf0aa;
}

.bars p:not(.legend) {
  display: grid;
  grid-template-columns: 64px minmax(0, 1fr) 104px;
  gap: 9px;
  align-items: center;
  font-size: 0.8rem;
  font-weight: 500;
}

.bars p:not(.legend) i {
  position: relative;
  height: 11px;
  border-radius: 4px;
  background: #dcc18f77;
}

u {
  position: absolute;
  top: -4px;
  bottom: -4px;
  border: 1.5px solid #3f7f4c;
  border-radius: 4px;
  background: #6aa87140;
}

s {
  position: absolute;
  inset: 0 auto 0 0;
  border-radius: 0 4px 4px 0;
  background: #a33322;
  transition: width 0.4s ease;
}

em {
  color: #6d4c2c;
  font-size: 0.76rem;
  font-style: normal;
  font-variant-numeric: tabular-nums;
  text-align: right;
  white-space: nowrap;
}

em b {
  color: #3a2412;
}

.legend {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  color: #6d4c2c;
  font-size: 0.73rem;
}

.legend i {
  flex: none;
  width: 16px;
  height: 11px;
  border: 1.5px solid #3f7f4c;
  border-radius: 3px;
  background: #6aa87140;
}

@media (max-height: 780px) {
  .bars {
    --gap: 6px;
    padding-block: 8px;
  }
}

@media (prefers-reduced-motion: reduce) {
  s {
    transition: none;
  }
}
</style>
