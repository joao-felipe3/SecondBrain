<template>
  <!-- Missões do dia e da semana (item 10): sugestões, nunca obrigatórias -->
  <section v-if="character?.missions" aria-labelledby="hero-missions-title">
    <div class="section-head">
      <h3 id="hero-missions-title" class="section-title">Missões</h3>
    </div>
    <div class="groups">
      <div v-for="group in groups" :key="group.title">
        <h4 class="group-title">{{ group.title }}</h4>
        <ul class="missions">
          <li
            v-for="mission in group.items"
            :key="mission.id"
            class="mission"
            :class="{ 'is-done': mission.done }"
          >
            <span class="mission-name">{{ mission.title }}</span>
            <strong class="mission-progress" :aria-label="mission.done ? 'cumprida' : undefined">
              {{ mission.done ? '✓' : `${mission.current}/${mission.target}` }}
            </strong>
            <small>{{ deltaLabel(mission) }}</small>
          </li>
        </ul>
      </div>
    </div>
    <!-- transparência da sorte (item 18): sempre visível quando o sorteio está ligado -->
    <p v-if="character.variableRewards" class="note luck">
      Recompensas aleatórias ligadas (faixa {{ character.variableRewards.label }}): cerca de
      {{ Math.round(character.variableRewards.chance * 100) }}% das conclusões rendem um bônus.
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { currentCharacter } from '~/composables/useCharacter';
import { deltaLabel } from '~/composables/utils/character';

const character = currentCharacter;
const groups = computed(() => [
  {
    title: character.value?.smallWins?.active ? 'Do dia (fáceis)' : 'Do dia',
    items: character.value?.missions?.daily ?? [],
  },
  { title: 'Da semana', items: character.value?.missions?.weekly ?? [] },
]);
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.groups {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0 2rem;
  break-inside: avoid;
}

.group-title {
  margin: 0;
  font-size: 0.85rem;
  font-weight: 600;
  color: var(--ink-soft);
}

.missions {
  margin: 0;
  padding: 0;
  list-style: none;
}

.mission {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0 0.75rem;
  padding: 0.3rem 0;
  font-size: 0.9rem;
  line-height: 1.35;
}

.mission + .mission {
  border-top: 1px solid rgba(92, 58, 30, 0.18);
}

.mission-progress {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.mission small {
  grid-column: 1 / -1;
  font-size: 0.78rem;
  color: var(--ink-soft);
}

.mission.is-done .mission-name {
  color: var(--ink-soft);
}

.mission.is-done .mission-progress {
  color: hsl(125, 40%, 24%);
}

.luck {
  margin-top: 0.4rem;
}

html.is-phone .groups {
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
}

html.is-phone .group-title,
html.is-phone .mission small {
  font-size: 0.85rem;
}
</style>
