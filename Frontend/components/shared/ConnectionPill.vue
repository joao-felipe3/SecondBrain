<!-- Só aparece sem conexão, ou enquanto há algo à espera de envio. Não cobre nada: os cliques passam por ela. -->
<template>
  <Transition name="pill">
    <div v-if="visible" class="connection-pill" role="status">
      <svg v-if="offline" class="pill-warn" viewBox="0 0 16 16" aria-hidden="true">
        <path
          d="M8 2.2 14.2 13.2H1.8L8 2.2Z"
          fill="#d9a14a"
          stroke="#2c1709"
          stroke-width="1"
          stroke-linejoin="round"
        />
        <rect x="7.35" y="6" width="1.3" height="3.8" rx="0.6" fill="#2c1709" />
        <circle cx="8" cy="11.35" r="0.75" fill="#2c1709" />
      </svg>
      <span>{{ text }}</span>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, watchEffect } from 'vue';
import { offline } from '~/composables/offline/connection';
import { waitingCount } from '~/composables/offline/outbox';
import { usePomodoro } from '~/composables/usePomodoro';

const { queue } = usePomodoro();
const waiting = computed(() => waitingCount.value + queue.value.length);
const visible = computed(() => Boolean(offline.value || waiting.value));
const text = computed(() => {
  const kept = waiting.value === 1 ? '1 registro guardado' : `${waiting.value} registros guardados`;
  if (!offline.value) return `Enviando ${kept}`;
  return waiting.value ? `Sem conexão · ${kept}` : 'Sem conexão';
});

if (typeof document !== 'undefined') {
  watchEffect(() => {
    document.documentElement.classList.toggle('has-connection-pill', visible.value);
  });
}
onBeforeUnmount(() => {
  if (typeof document !== 'undefined') {
    document.documentElement.classList.remove('has-connection-pill');
  }
});
</script>

<style scoped>
.connection-pill {
  position: fixed;
  top: calc(env(safe-area-inset-top, 0px) + 8px);
  left: 50%;
  z-index: 9700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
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

.pill-warn {
  flex: none;
  width: 14px;
  height: 14px;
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

html.is-phone .connection-pill {
  top: calc(env(safe-area-inset-top, 0px) + 52px);
  right: auto;
  left: 50%;
  width: max-content;
  max-width: calc(100vw - 44px);
  padding: 2px 11px;
  border: 1px solid #8a5e2c;
  border-radius: 2px;
  background: linear-gradient(180deg, #f3e4c2 0%, #dfc698 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 250, 236, 0.85),
    0 3px 8px rgba(14, 7, 2, 0.45);
  color: #361c0a;
  font-size: 0.65rem;
  font-weight: 700;
  line-height: 1.25;
  transform: translateX(-50%);
}

html.is-phone .connection-pill::before,
html.is-phone .connection-pill::after {
  content: '';
  position: absolute;
  top: 2px;
  width: 10px;
  height: calc(100% - 2px);
  border: 1px solid #7c5224;
  background: linear-gradient(180deg, #dcc190 0%, #c19f6a 100%);
}

html.is-phone .connection-pill::before {
  left: -11px;
  border-right: 0;
  clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 38% 50%);
}

html.is-phone .connection-pill::after {
  right: -11px;
  border-left: 0;
  clip-path: polygon(0 0, 100% 0, 62% 50%, 100% 100%, 0 100%);
}

html.is-phone .pill-warn {
  width: 11px;
  height: 11px;
}
</style>
