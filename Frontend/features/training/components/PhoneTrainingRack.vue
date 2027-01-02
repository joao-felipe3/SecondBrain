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
      <svg viewBox="-24 -30 48 62" aria-hidden="true">
        <template v-if="day.mark === 'rest'">
          <circle cy="-2" r="16" class="peg" />
          <path :d="ICONS.leaf" class="peg-leaf" transform="translate(0 -2) scale(.95)" />
        </template>
        <template v-else>
          <path :d="SHIELD" class="rim" />
          <path :d="SHIELD" class="face" transform="scale(.83)" />
          <path d="M0 -19V21M-16 -3H16" class="cross" />
          <path :d="icon(day)" class="icon" :class="{ 'is-solid': day.cardio && day.mark !== 'done' }" />
        </template>
      </svg>
      <span>{{ day.today ? 'hoje' : day.label }}</span>
    </button>
  </div>
</template>

<script setup lang="ts">
import type { RackDay } from '../phoneTraining';

defineProps<{ days: RackDay[]; selected: string }>();
defineEmits<{ select: [key: string] }>();

const SHIELD =
  'M0 -25C9 -20 15 -19 21 -20V1C21 14 10 22 0 28C-10 22 -21 14 -21 1V-20C-15 -19 -9 -20 0 -25z';
const ICONS = {
  check: 'M-7 0l5 5.5L8 -6',
  swords: 'M-8 -8L5 5M8 -8L-5 5M2 8l6 -6M-2 8l-6 -6M6 6l3 3M-6 6l-3 3',
  heart: 'M0 8S-9 2 -9 -3.5A4.6 4.6 0 0 1 0 -5A4.6 4.6 0 0 1 9 -3.5C9 2 0 8 0 8z',
  leaf: 'M-6 7C-7 -4 0 -8 8 -8C8 2 3 8 -6 7zM-8 9L3 -3',
};

const tone = (day: RackDay) => (day.today && day.mark === 'planned' ? 'now' : day.mark);
const icon = (day: RackDay) =>
  day.mark === 'done' ? ICONS.check : day.cardio ? ICONS.heart : ICONS.swords;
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
  overflow: visible;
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

.rim {
  fill: #c9943f;
  stroke: #1d0f07;
  stroke-width: 1.6;
  filter: drop-shadow(1.5px 3px 0 #0007);
}

.face {
  fill: var(--face);
  stroke: #1d0f07;
  stroke-width: 1.2;
}

.is-done {
  --face: #3d7a4b;
}

.is-now {
  --face: #b3361f;
}

.is-planned {
  --face: #3f6c94;
}

.cross {
  stroke: #ffffff24;
  stroke-width: 4;
}

.icon {
  fill: none;
  stroke: #fdeec6;
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.icon.is-solid {
  fill: #fdeec6;
}

.peg {
  fill: #1d0f0766;
  stroke: #8a6a44;
  stroke-width: 1.6;
  stroke-dasharray: 3 4;
}

.peg-leaf {
  fill: none;
  stroke: #b9935a;
  stroke-width: 1.8;
  stroke-linecap: round;
  stroke-linejoin: round;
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
