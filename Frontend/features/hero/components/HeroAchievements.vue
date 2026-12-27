<template>
  <!-- Conquistas por evidência (item 8) -->
  <section v-if="achievements.length" aria-labelledby="hero-achievements-title">
    <div class="section-head">
      <h3 id="hero-achievements-title" class="section-title">Conquistas</h3>
      <span class="note">{{ unlocked }} de {{ achievements.length }}</span>
    </div>
    <ul class="achievements">
      <li
        v-for="achievement in achievements"
        :key="achievement.id"
        class="achievement"
        :class="{ 'is-locked': !achievement.unlocked }"
      >
        <UiRibbonMedal
          class="medal"
          :color="achievement.unlocked ? 'gold' : 'blue'"
          size="sm"
          :icon="achievement.unlocked ? '★' : '·'"
          :label="achievement.unlocked ? 'Conquistada' : 'Ainda não'"
        />
        <span class="text">
          <strong>
            {{ achievement.name }}
            <span v-if="!achievement.unlocked" class="progress">
              {{ achievement.current }}/{{ achievement.target }}
            </span>
          </strong>
          <small>{{ achievement.description }}</small>
        </span>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import UiRibbonMedal from '~/components/ui/diegetic/UiRibbonMedal.vue';
import { currentCharacter } from '~/composables/useCharacter';

const achievements = computed(() => currentCharacter.value?.achievements ?? []);
const unlocked = computed(() => achievements.value.filter((a) => a.unlocked).length);
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.achievements {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.55rem 1.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.achievement {
  display: flex;
  gap: 0.55rem;
  break-inside: avoid;
}

.medal {
  flex: none;
}

/* ainda não conquistada: a fita perde a cor, e o texto continua legível */
.is-locked .medal {
  opacity: 0.45;
  filter: grayscale(1);
}

.text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  line-height: 1.3;
}

.text strong {
  display: flex;
  gap: 0.5rem;
  justify-content: space-between;
  font-size: 0.875rem;
  font-weight: 600;
}

.progress {
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.text small {
  font-size: 0.78rem;
  color: var(--ink-soft);
}

.is-locked strong {
  color: var(--ink-soft);
}

html.is-phone .achievements {
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}

html.is-phone .text small {
  font-size: 0.85rem;
}
</style>
