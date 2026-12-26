<!-- Só aparece com o banco de teste aberto. Cabe na faixa livre acima das placas e da barra das salas. -->
<template>
  <div v-if="testDatabase" class="test-tab">Ambiente de teste</div>
</template>

<script setup lang="ts">
import { testDatabase } from '~/composables/offline/connection';
</script>

<style scoped>
.test-tab {
  position: fixed;
  top: 0;
  left: 50%;
  z-index: 9700;
  padding: 0 12px;
  border-radius: 0 0 6px 6px;
  background: #e9c069;
  color: #2b1a10;
  font: 600 0.72rem/16px var(--font-guild-body);
  white-space: nowrap;
  pointer-events: none;
  transform: translateX(-50%);
}
</style>
