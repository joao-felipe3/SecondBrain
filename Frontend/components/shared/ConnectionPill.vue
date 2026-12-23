<!-- Só aparece sem conexão, ou enquanto há algo à espera de envio. Não cobre nada: os cliques passam por ela. -->
<template>
  <Transition name="pill">
    <div v-if="offline || waiting" class="connection-pill" role="status">{{ text }}</div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { offline } from '~/composables/offline/connection';
import { waitingCount } from '~/composables/offline/outbox';
import { usePomodoro } from '~/composables/usePomodoro';

const { queue } = usePomodoro();
const waiting = computed(() => waitingCount.value + queue.value.length);
const text = computed(() => {
  const kept = waiting.value === 1 ? '1 registro guardado' : `${waiting.value} registros guardados`;
  if (!offline.value) return `Enviando ${kept}`;
  return waiting.value ? `Sem conexão · ${kept}` : 'Sem conexão';
});
</script>

<style scoped>
.connection-pill {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 8px);
  left: 50%;
  z-index: 9700;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 4px 14px;
  border: 1px solid rgba(212, 165, 55, 0.45);
  border-radius: 999px;
  background: rgba(24, 17, 14, 0.94);
  color: #f5ebd6;
  font-size: 0.78rem;
  text-align: center;
  pointer-events: none;
  transform: translateX(-50%);
}
.pill-enter-active,
.pill-leave-active {
  transition: opacity 0.2s ease;
}
/* o envio normal leva menos que isto: a faixa não pisca a cada pomodoro */
.pill-enter-active {
  transition-delay: 1.5s;
}
.pill-enter-from,
.pill-leave-to {
  opacity: 0;
}
</style>
