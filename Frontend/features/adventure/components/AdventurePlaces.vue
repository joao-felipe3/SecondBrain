<template>
  <!-- cantos de regiões antigas que as relíquias abrem -->
  <section v-if="places.length" class="places" aria-label="Lugares">
    <h4>Lugares</h4>
    <ul>
      <li v-for="place in places" :key="place.id" :class="`is-${place.status}`">
        <span>
          <b>{{ place.title }}</b> ({{ REGIONS[place.region].name }})
          <small v-if="place.hint">{{ place.hint }}</small>
          <small v-else-if="place.status === 'here'">Os próximos focos são aqui.</small>
          <small v-else-if="place.status === 'done'">Visitado.</small>
        </span>
        <button
          v-if="place.status === 'open' || place.status === 'here'"
          type="button"
          class="places-btn"
          :disabled="busy"
          @click="goTo(place.status === 'here' ? null : place.id)"
        >
          {{ place.status === 'here' ? 'Voltar à trilha' : 'Ir' }}
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { REGIONS } from '~/features/adventure/composables/regions';
import { useAdventure } from '~/features/adventure/composables/useAdventure';

const { view, busy, goTo } = useAdventure();
const places = computed(() => view.value?.places ?? []);
</script>

<style scoped>
.places h4 {
  margin: 0.4rem 0 0.2rem;
}
.places ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
.places li {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.25rem 0;
}
.places small {
  display: block;
}
.places li.is-locked {
  opacity: 0.7;
}
.places-btn {
  flex: none;
  padding: 0.25rem 0.8rem;
  border: 2px solid #8a6231;
  border-radius: 8px;
  background: #f6e7c4;
  color: #2b190d;
  font-weight: 700;
  cursor: pointer;
}
</style>
