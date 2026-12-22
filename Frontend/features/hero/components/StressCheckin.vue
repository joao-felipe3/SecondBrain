<template>
  <!-- Check-in opcional de estresse (Fase 14, item 13): um toque por período do dia -->
  <div v-if="isActive && snapshot">
    <p id="hero-stress-label" class="row-label">Pressão (opcional)</p>
    <div class="options" role="group" aria-labelledby="hero-stress-label">
      <button
        v-for="o in STRESS_OPTIONS"
        :key="o.value"
        type="button"
        class="option"
        :class="{ 'is-current': answer?.level === o.value }"
        :aria-pressed="answer?.level === o.value"
        :disabled="busy || !!answer"
        @click="pick(o.value)"
      >
        {{ o.label }}
      </button>
    </div>
    <p class="note">
      <template v-if="answer">Anotado. Dá para responder de novo às {{ answer.nextHour }}h.</template>
      <template v-else>Calma ajuda a Sanidade; pressão alta pesa um pouco.</template>
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useCharacter } from '~/composables/useCharacter';
import { STRESS_OPTIONS, type StressLevel } from '~/composables/utils/vitals';

const { snapshot, isActive, stressCheckIn } = useCharacter();
const busy = ref(false);
const answer = computed(() => snapshot.value?.stress ?? null);

async function pick(level: StressLevel) {
  busy.value = true;
  await stressCheckIn(level);
  busy.value = false;
}
</script>

<style scoped>
.row-label {
  margin: 0.55rem 0 0.25rem;
  font-size: 0.72rem;
  color: var(--ink-soft);
  text-transform: uppercase;
  letter-spacing: 0.08em;
}

.options {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}

.option {
  min-height: 2.25rem;
  padding: 0.3rem 0.85rem;
  font: inherit;
  font-size: 0.85rem;
  color: var(--ink);
  background: hsla(35, 50%, 70%, 0.35);
  border: 1px dashed rgba(92, 58, 30, 0.5);
  border-radius: 999px;
  cursor: pointer;
}

.option:hover:not(:disabled) {
  background: hsla(35, 60%, 65%, 0.65);
}

.option:disabled {
  cursor: default;
}

.option:disabled:not(.is-current) {
  opacity: 0.6;
}

.option.is-current {
  font-weight: 700;
  background: linear-gradient(180deg, hsl(45, 85%, 72%), hsl(40, 75%, 58%));
  border-color: hsl(38, 70%, 35%);
  border-style: solid;
}

.option:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 2px;
}

.note {
  margin: 0.3rem 0 0;
  font-size: 0.82rem;
  color: var(--ink-soft);
}
</style>
