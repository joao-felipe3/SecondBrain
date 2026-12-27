<template>
  <!-- A energia registrada nos últimos 7 dias, para o modo simples: com o jogo ligado, a aba Vitais já mostra a semana -->
  <section aria-labelledby="hero-energy-title">
    <div class="section-head">
      <h3 id="hero-energy-title" class="section-title">Energia nos últimos 7 dias</h3>
    </div>
    <p class="note">
      <template v-if="hovered">{{ hovered }}</template>
      <template v-else-if="current">
        Agora: <strong>{{ current.label }}</strong
        >. {{ current.hint }}
      </template>
      <template v-else>Registre a energia na aba Hoje para ver o histórico aqui.</template>
    </p>
    <div class="chart"><HeroWeekChart :days="days" @hover="hovered = $event" /></div>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import HeroWeekChart, { type WeekDay } from '~/features/hero/components/HeroWeekChart.vue';
import { energyLevelOf } from '~/features/hero/composables/useWellbeing';
import { dayKey } from '~/composables/utils/dayKeys';
import { shortDay } from '~/composables/utils/waiting';
import { useWellbeingStore } from '~/stores/wellbeing';

const wellbeing = useWellbeingStore();
const hovered = ref<string | null>(null);
const current = computed(() =>
  wellbeing.lastEnergy ? energyLevelOf(wellbeing.lastEnergy.value) : null,
);

const days = computed<WeekDay[]>(() =>
  wellbeing.energyWeek.map(({ start, value, level }) => {
    const date = new Date(start);
    const name = date.toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
    return {
      key: start,
      value,
      name,
      text: `${name} ${shortDay(dayKey(date))}: ${level ? level.label : 'sem registro'}`,
    };
  }),
);
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.chart {
  --vital: var(--vital-energy);

  height: 7rem;
  margin-top: 0.75rem;
}
</style>
