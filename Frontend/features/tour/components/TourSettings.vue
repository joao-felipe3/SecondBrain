<!-- Rever o passeio guiado, nos Ajustes. -->
<template>
  <div class="tour-settings">
    <h3>Passeio do Foguinho</h3>
    <p>Criar uma missão, focar e concluir, com ele apontando o caminho.</p>
    <button type="button" @click="replay">Rever o passeio</button>
  </div>
</template>

<script setup lang="ts">
import { startTour } from '../composables/useTour';

const emit = defineEmits<{ started: [] }>();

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
