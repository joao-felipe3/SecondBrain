<template>
  <!--
    Energia do herói: cinco níveis com nome (aba Hoje, junto do rendimento) e os últimos 7 dias (aba Herói). O valor gravado é 0..100 com
    hora e origem (`manual`): a Fase 14 (Mana, readiness, Rested XP) lê o mesmo registro, e o HRV e o sono do celular
    entram como outra origem, sem mudar este contrato. Fica só neste navegador (ver stores/wellbeing.ts).
  -->
  <div v-if="show('levels')">
    <div class="levels" role="group" aria-labelledby="hero-energy-label">
      <button
        v-for="(level, index) in ENERGY_LEVELS"
        :key="level.value"
        type="button"
        class="level"
        :class="{ 'is-current': current?.value === level.value }"
        :aria-pressed="current?.value === level.value"
        :title="level.hint"
        @click="choose(level.value)"
      >
        <span class="level-bars" aria-hidden="true">
          <i v-for="n in 5" :key="n" :class="{ on: n <= index + 1 }"></i>
        </span>
        <span class="level-name">{{ level.label }}</span>
      </button>
    </div>
    <p class="caption">
      <template v-if="last && current">
        {{ current.label }} desde as {{ timeOf(last.at) }} ({{ dayPart(last.at) }})
      </template>
      <template v-else>Sem registro de energia.</template>
    </p>
  </div>

  <section v-if="show('week')" aria-labelledby="hero-energy-title">
    <h3 id="hero-energy-title" class="section-title">Energia nos últimos 7 dias</h3>
    <p class="caption">
      <template v-if="current"
        >Agora: <strong>{{ current.label }}</strong
        >. {{ current.hint }}</template
      >
      <template v-else>Registre a energia na aba Hoje para ver o histórico aqui.</template>
    </p>
    <ol class="week" aria-label="Energia nos últimos 7 dias">
      <li v-for="day in week" :key="day.start" :title="dayTitle(day)">
        <span class="bar" aria-hidden="true">
          <span
            v-if="day.value !== null"
            class="fill"
            :class="`tone-${toneOf(day.value)}`"
            :style="{ height: `${Math.max(day.value, 8)}%` }"
          ></span>
        </span>
        <span class="wd">{{ weekday(day.start) }}</span>
      </li>
    </ol>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  ENERGY_LEVELS,
  dayPart,
  energyLevelOf,
  type EnergyDay,
} from '~/features/hero/composables/useWellbeing';
import { useWellbeingStore } from '~/stores/wellbeing';
import { useCharacter } from '~/composables/useCharacter';

/** `levels`: os botões (aba Hoje); `week`: o histórico (aba Herói). Sem `part`, os dois. */
const props = defineProps<{ part?: 'levels' | 'week' }>();
const show = (part: string) => !props.part || props.part === part;

const wellbeing = useWellbeingStore();

const last = computed(() => wellbeing.lastEnergy);
const current = computed(() => (last.value ? energyLevelOf(last.value.value) : null));
const week = computed(() => wellbeing.energyWeek);

function choose(value: number) {
  wellbeing.log({ energy: value, energySource: 'manual' });
  void useCharacter().setManualEnergy(value);
}

const timeOf = (at: number) =>
  new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
const weekday = (start: number) =>
  new Date(start).toLocaleDateString('pt-BR', { weekday: 'short' }).replace('.', '');
const toneOf = (value: number) => (value < 35 ? 'low' : value < 65 ? 'mid' : 'high');
const dayTitle = (day: EnergyDay) =>
  `${new Date(day.start).toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'short' })}: ${
    day.level ? day.level.label : 'sem registro'
  }`;
</script>

<style scoped>
.levels {
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 0.35rem;
}

.level {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.4rem 0.2rem;
  font: inherit;
  font-size: 0.78rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.35);
  border: 1px dashed rgba(92, 58, 30, 0.5);
  border-radius: 8px;
  cursor: pointer;
  transition: background 0.15s ease;
}

.level:hover {
  background: hsla(35, 60%, 65%, 0.65);
}

.level:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

.level.is-current {
  border-style: solid;
  border-color: hsl(38, 70%, 35%);
  background: linear-gradient(180deg, hsl(45, 85%, 72%), hsl(40, 75%, 58%));
  font-weight: 700;
}

/* a "bateria": uma barra a mais por nível */
.level-bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 0.9rem;
}

.level-bars i {
  width: 4px;
  height: 100%;
  background: rgba(92, 58, 30, 0.25);
  border-radius: 1px;
}

.level-bars i:nth-child(1) {
  height: 30%;
}
.level-bars i:nth-child(2) {
  height: 45%;
}
.level-bars i:nth-child(3) {
  height: 60%;
}
.level-bars i:nth-child(4) {
  height: 80%;
}
.level-bars i:nth-child(5) {
  height: 100%;
}

.level-bars i.on {
  background: hsl(38, 75%, 38%);
}

.caption {
  margin: 0.5rem 0 0.4rem;
  font-size: 0.82rem;
  color: var(--ink-soft);
}

.week {
  display: grid;
  grid-template-columns: repeat(7, minmax(0, 1fr));
  gap: 0.3rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.week li {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.15rem;
}

.bar {
  display: flex;
  align-items: flex-end;
  width: 100%;
  height: 1.8rem;
  background: hsla(25, 40%, 25%, 0.12);
  border-radius: 3px;
  overflow: hidden;
}

.fill {
  display: block;
  width: 100%;
  border-radius: 3px 3px 0 0;
}

.fill.tone-low {
  background: hsl(10, 55%, 42%);
}
.fill.tone-mid {
  background: hsl(38, 70%, 48%);
}
.fill.tone-high {
  background: hsl(110, 35%, 38%);
}

.wd {
  font-size: 0.68rem;
  text-transform: capitalize;
  color: var(--ink-soft);
}

@media (max-width: 420px) {
  .level-name {
    font-size: 0.68rem;
  }
}
</style>
