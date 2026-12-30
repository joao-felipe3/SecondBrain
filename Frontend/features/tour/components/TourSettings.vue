<!-- Rever o passeio guiado, nos Ajustes. -->
<template>
  <div class="tour-settings">
    <h3>Passeio do Foguinho</h3>
    <p>Escolha um capítulo para ver. Os marcados com ✓ você já viu.</p>
    <div class="tour-list">
      <button type="button" @click="replay">Primeiros passos</button>
      <button v-for="chapter in CHAPTERS" :key="chapter.id" type="button" @click="show(chapter.id)">
        {{ chapters.seen.includes(chapter.id) ? '✓ ' : '' }}{{ chapter.title }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { CHAPTERS } from '../composables/chapters';
import { endTour, openChapter, startTour, useTour } from '../composables/useTour';

const emit = defineEmits<{ started: [] }>();

const { chapters } = useTour();

/** O balão dá lugar ao capítulo: o primeiro passeio, se estiver aberto, termina. */
function show(id: string) {
  endTour();
  openChapter(id);
  emit('started');
}

function replay() {
  startTour();
  emit('started');
}
</script>

<style scoped>
.tour-settings {
  display: grid;
  gap: 0.6rem;
  justify-items: start;
  margin-top: 1.5rem;
}
.tour-list {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
}
h3 {
  margin: 0;
  font-size: 1.05rem;
}
p {
  margin: 0;
  color: var(--ink-soft);
  font-size: 0.85rem;
}
button {
  min-height: 32px;
  padding: 4px 10px;
  background: rgba(255, 252, 242, 0.85);
  border: 1.5px solid #6a4520;
  border-radius: 7px;
  color: #35190a;
  font-size: 0.8rem;
  font-weight: 700;
  cursor: pointer;
}
</style>
