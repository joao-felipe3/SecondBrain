<template>
  <!-- Rendimento: um toque, no máximo um por hora (regra do servidor). O herói muda de semblante com a resposta. -->
  <div class="ask" role="group" aria-labelledby="hero-mood-label">
    <div>
      <p id="hero-mood-label" class="ask-label">Rendimento</p>
      <p v-if="player.checkedInToday" class="ask-status">
        {{ wait > 0 ? `de novo em ${wait} min` : `anotado às ${doneAt}` }}
      </p>
    </div>
    <div class="options">
      <button
        v-for="c in CHECKINS"
        :key="c.mood"
        type="button"
        class="option checkin-btn"
        :class="{ 'is-current': isCurrent(c.mood) }"
        :aria-pressed="isCurrent(c.mood)"
        :disabled="busy"
        @click="answer(c.mood)"
      >
        <UiWaxSeal :color="c.color" size="sm" :icon="c.icon" />
        <span>{{ c.label }}</span>
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import UiWaxSeal from '~/components/ui/diegetic/UiWaxSeal.vue';
import { currentCharacter } from '~/composables/useCharacter';
import { timeOf } from '~/composables/utils/taskReminder';
import type { HeroMood } from '~/features/hero/composables/useHeroAvatar';
import { usePlayerStore } from '~/stores/player';

const CHECKINS = [
  { mood: 'produtivo', label: 'Produtivo', color: 'gold', icon: '★' },
  { mood: 'neutro', label: 'Neutro', color: 'amber', icon: '●' },
  { mood: 'distracao', label: 'Distração', color: 'blue', icon: '☁' },
] as const;

const player = usePlayerStore();
const busy = ref(false);
const wait = computed(() => currentCharacter.value?.mood?.nextInMinutes ?? 0);
const doneAt = computed(() => (player.moodAt ? timeOf(new Date(player.moodAt)) : ''));
const isCurrent = (mood: HeroMood) => player.checkedInToday && player.mood === mood;

async function answer(mood: HeroMood) {
  busy.value = true;
  try {
    await player.checkin(mood);
  } finally {
    busy.value = false;
  }
}
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
