<!-- Uma linha só: o foco ou a pausa que corre em outro aparelho. Não cobre nada, os cliques passam por ela. -->
<template>
  <div v-if="line" class="other-timer" role="status">{{ line }}</div>
</template>

<script setup lang="ts">
import { useOtherTimers } from '~/features/pomodoro/composables/useOtherTimers';

const { line } = useOtherTimers();
</script>

<style scoped>
.other-timer {
  position: fixed;
  bottom: 14px;
  left: 50%;
  z-index: 9690;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 4px 14px;
  border: 1px solid rgba(212, 165, 55, 0.45);
  border-radius: 999px;
  background: rgba(24, 17, 14, 0.94);
  color: #f5ebd6;
  font-size: 0.78rem;
  pointer-events: none;
  transform: translateX(-50%);
}

/* no celular fica logo abaixo da barra do herói; no computador, o rodapé é o canto livre */
html.is-phone .other-timer {
  top: calc(env(safe-area-inset-top, 0px) + 60px);
  bottom: auto;
  padding: 2px 11px;
  font-size: 0.69rem;
}

/* a faixa de sem conexão usa o mesmo lugar */
html.is-phone.has-connection-pill .other-timer {
  margin-top: 24px;
}
</style>
