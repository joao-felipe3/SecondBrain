<!-- Dica descartável do Mural no celular: como mover um contrato -->
<template>
  <div v-if="!tipHidden" class="mural-swipe-tip" role="note">
    <svg class="tip-bulb" viewBox="0 0 18 18" aria-hidden="true">
      <path
        d="M9 1.8a5 5 0 0 0-3.1 8.9c.6.5 1 1.2 1.1 2h4c.1-.8.5-1.5 1.1-2A5 5 0 0 0 9 1.8Z"
        fill="#f6c84a"
        stroke="#6b451f"
        stroke-width="1"
      />
      <path d="M7.2 14.3h3.6M7.8 16h2.4" stroke="#6b451f" stroke-width="1.2" stroke-linecap="round" />
    </svg>
    <span>Deslize o contrato para mover entre colunas ou toque nele para abrir</span>
    <button type="button" class="tip-close" aria-label="Fechar dica" @click="hideTip">✕</button>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue';

const TIP_KEY = 'sb:mural-swipe-tip-hidden';

const tipHidden = ref(false);
onMounted(() => {
  try {
    tipHidden.value = window.localStorage.getItem(TIP_KEY) === '1';
  } catch {
    tipHidden.value = false;
  }
});
function hideTip() {
  tipHidden.value = true;
  try {
    window.localStorage.setItem(TIP_KEY, '1');
  } catch {
    // ignore storage quota / privacy mode
  }
}
</script>

<style scoped>
.mural-swipe-tip {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px 6px 9px;
  border: 1px solid rgba(154, 114, 60, 0.65);
  border-radius: 5px;
  background: linear-gradient(180deg, #f3e6c6 0%, #e4d0a2 100%);
  box-shadow:
    inset 0 1px 0 rgba(255, 252, 240, 0.8),
    0 2px 6px rgba(0, 0, 0, 0.34);
  color: #361d0b;
  font: 500 0.72rem/1.25 var(--font-guild-body);
}

.tip-bulb {
  flex: none;
  width: 15px;
  height: 15px;
}

.mural-swipe-tip > span {
  flex: 1;
  min-width: 0;
}

.tip-close {
  flex: none;
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  /* o alvo cresce sem engordar a dica */
  margin: -10px -8px -10px 0;
  border-radius: 50%;
  color: #6b451f;
  font-size: 0.75rem;
  font-weight: 700;
}
</style>
