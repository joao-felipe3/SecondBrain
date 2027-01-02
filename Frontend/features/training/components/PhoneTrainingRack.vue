<!--
  A semana de treino na parede da arena: um escudo por dia, pendurado na trave. Verde é treino feito, vermelho é o de
  hoje, azul é planejado e a folha é descanso. Tocar num dia mostra o treino dele no cartão.
-->
<template>
  <div class="rack" role="group" aria-label="Treinos da semana">
    <button
      v-for="day in days"
      :key="day.key"
      type="button"
      class="rack-day"
      :class="[`is-${tone(day)}`, { 'is-open': day.key === selected }]"
      :aria-pressed="day.key === selected"
      :aria-label="`${day.name}${day.today ? ', hoje' : ''}: ${spoken(day)}`"
      @click="$emit('select', day.key)"
    >
      <PhoneTrainingShield :tone="tone(day)" :cardio="day.cardio" />
      <span>{{ day.today ? 'hoje' : day.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { RackDay } from '../phoneTraining';
import PhoneTrainingShield from './PhoneTrainingShield.vue';

defineProps<{ days: RackDay[]; selected: string }>();
defineEmits<{ select: [key: string] }>();

const tone = (day: RackDay) => (day.today && day.mark === 'planned' ? 'now' : day.mark);
function spoken(day: RackDay): string {
  if (day.mark === 'rest') return 'descanso';
  const titles = day.sessions.map((s) => s.title).join(' e ');
  return day.mark === 'done' ? `${titles}, feito` : titles;
}
</script>

<style scoped>
.rack {
  display: grid;
  grid-template-columns: repeat(7, 1fr);
  height: var(--rack);
  padding: 0 max(6px, calc(50% - 350px));
  background:
    linear-gradient(#0009, transparent 32%, transparent 78%, #0006),
    /* a trave onde os escudos ficam pendurados */
    linear-gradient(#1d0f07 0 2px, #8a5630 2px 4px, #6b3d1d 4px 7px, #1d0f07 7px 9px) 0 21px / 100% 9px
      no-repeat,
    repeating-linear-gradient(90deg, #4a2714 0 54px, #2f170a 54px 56px);
}

.rack-day {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 1px;
  min-width: 0;
  padding: 0 0 5px;
  color: #e0c698;
  font: 500 0.72rem/1.3 var(--font-guild-body);
}

/* o prego do dia */
.rack-day::before {
  content: '';
  position: absolute;
  top: 24px;
  width: 9px;
  height: 9px;
  border: 1.5px solid #1d0f07;
  background: #8a5a2c;
}

.rack-day svg {
  position: relative;
  width: 46px;
  height: calc(var(--rack) - 52px);
  transform-origin: 50% 20%;
  transition: transform 0.18s ease;
}

.is-open {
  color: #ffe2a0;
  font-weight: 700;
}

.is-open::after {
  content: '';
  position: absolute;
  inset: 4px -8px -2px;
  z-index: -1;
  background: radial-gradient(closest-side, #ffc86099, transparent);
  pointer-events: none;
}

.is-open svg {
  transform: scale(1.16);
}

.rack-day:focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: -3px;
}

@media (prefers-reduced-motion: reduce) {
  .rack-day svg {
    transition: none;
  }
}
</style>
