<template>
  <!-- Check-in opcional de estresse (Fase 14, item 13): um toque por período do dia -->
  <div v-if="isActive && snapshot" class="ask" role="group" aria-labelledby="hero-stress-label">
    <div title="Calma ajuda a Sanidade; pressão alta pesa um pouco.">
      <p id="hero-stress-label" class="ask-label">Pressão</p>
      <p class="ask-status">{{ answer ? `anotado, de novo às ${answer.nextHour}h` : 'opcional' }}</p>
    </div>
    <div class="options">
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

<style scoped src="~/assets/css/sheet-parts.css"></style>
