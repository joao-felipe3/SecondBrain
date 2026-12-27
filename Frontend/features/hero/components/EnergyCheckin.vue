<template>
  <!--
    Energia do herói em cinco níveis com nome. O valor gravado é 0..100 com hora e origem (`manual`): a Fase 14 (Mana,
    readiness, Rested XP) lê o mesmo registro, e o HRV e o sono do celular entram como outra origem, sem mudar este
    contrato (ver stores/wellbeing.ts).
  -->
  <div class="ask" role="group" aria-labelledby="hero-energy-label">
    <div>
      <p id="hero-energy-label" class="ask-label">Energia</p>
      <p class="ask-status">
        {{ last ? whenText(new Date(last.at)) : 'sem registro' }}
      </p>
    </div>
    <div class="options">
      <button
        v-for="(level, index) in ENERGY_LEVELS"
        :key="level.value"
        type="button"
        class="option level"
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
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { ENERGY_LEVELS, energyLevelOf } from '~/features/hero/composables/useWellbeing';
import { useCharacter } from '~/composables/useCharacter';
import { whenText } from '~/composables/utils/taskReminder';
import { useWellbeingStore } from '~/stores/wellbeing';

const wellbeing = useWellbeingStore();
const last = computed(() => wellbeing.lastEnergy);
const current = computed(() => (last.value ? energyLevelOf(last.value.value) : null));

function choose(value: number) {
  wellbeing.log({ energy: value, energySource: 'manual' });
  void useCharacter().setManualEnergy(value);
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
/* a "bateria" em cima do nome, uma barra a mais por nível: ao lado, os nomes compridos quebrariam a linha */
.level {
  flex-direction: column;
  flex-wrap: nowrap;
  gap: 2px;
}

.level-bars {
  display: flex;
  align-items: flex-end;
  gap: 2px;
  height: 0.85rem;
}

.level-bars i {
  width: 3px;
  height: 100%;
  background: rgba(92, 58, 30, 0.28);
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

.level-bars i.on {
  background: hsl(34, 85%, 32%);
}

html.is-phone .options {
  gap: 4px;
}

html.is-phone .level {
  gap: 4px;
  min-height: 52px;
  padding: 4px 0;
  font-size: 0.8rem;
}
</style>
