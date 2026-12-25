<!-- Só aparece durante uma ausência: lembra que o app está parado e deixa voltar antes. -->
<template>
  <div v-if="period" class="absence-ribbon" role="status">
    <span>Ausência até {{ shortDay(period.to) }}</span>
    <button type="button" :disabled="busy" @click="end(period)">Voltei antes</button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { absenceOn } from '~/composables/utils/absence';
import { shortDay } from '~/composables/utils/waiting';
import { useAbsence } from '~/features/absence/composables/useAbsence';

const { busy, today, end } = useAbsence();
const period = computed(() => absenceOn(today.value));
</script>

<style scoped>
.absence-ribbon {
  /* na linha do Foco e da Descarga, sem cobrir a placa da sala */
  position: fixed;
  bottom: 18px;
  left: 248px;
  z-index: 940;
  display: flex;
  align-items: center;
  gap: 0.8rem;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 2px 8px 2px 16px;
  border: 1px solid rgba(212, 165, 55, 0.45);
  border-radius: 999px;
  background: rgba(24, 17, 14, 0.94);
  color: #f5ebd6;
  font-size: 0.85rem;
}

button {
  min-height: 32px;
  padding: 0 0.6rem;
  border: 0;
  background: none;
  font: inherit;
  color: #e9c069;
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

button:disabled {
  opacity: 0.6;
  cursor: default;
}

button:focus-visible {
  outline: 2px solid #d4a537;
  border-radius: 999px;
}

/* no celular embaixo ficam as abas: vai por cima da arte do topo */
@media (max-width: 959px), (orientation: portrait) {
  .absence-ribbon {
    top: calc(env(safe-area-inset-top, 0px) + 8px);
    bottom: auto;
    left: 50%;
    transform: translateX(-50%);
  }

  button {
    min-height: 44px;
  }
}
</style>
