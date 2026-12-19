<template>
  <aside
    v-if="activeCelebration"
    class="mcel-toast"
    role="status"
    aria-live="polite"
    aria-label="Micro-celebração de conquista"
  >
    <div class="mcel-head">
      <span class="mcel-title">🎉 Missão Cumprida!</span>
      <button type="button" class="mcel-close" aria-label="Fechar" @click="clearCelebration">
        ✕
      </button>
    </div>
    <p class="mcel-name">{{ activeCelebration.taskName }}</p>
    <p v-if="activeCelebration.bonusLabel" class="mcel-bonus">
      ✨ Bônus surpresa ({{ activeCelebration.bonusLabel }})!
    </p>
    <div class="mcel-foot">
      <button type="button" class="mcel-mute" @click="disableCelebrationsQuick">
        Silenciar celebrações
      </button>
    </div>
  </aside>
</template>

<script setup lang="ts">
import { useMicroCelebration } from '~/composables/ui/useMicroCelebration';

const { activeCelebration, clearCelebration, disableCelebrationsQuick } = useMicroCelebration();
</script>

<style scoped>
.mcel-toast {
  position: fixed;
  top: 72px;
  right: 18px;
  z-index: 2600;
  width: min(320px, calc(100vw - 32px));
  padding: 0.75rem 0.95rem;
  border-radius: 9px 12px 10px 11px;
  border: 2px solid rgba(212, 175, 55, 0.75);
  background: linear-gradient(180deg, #f7eac8 0%, #e6cf9a 100%);
  color: #241002;
  font-family: 'IM Fell English', Georgia, serif;
  box-shadow: 0 12px 32px rgba(0, 0, 0, 0.55);
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.mcel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
}
.mcel-title {
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-weight: 700;
  color: #8e1408;
  font-size: 0.98rem;
}
.mcel-close {
  border: 0;
  background: transparent;
  color: #3f220a;
  cursor: pointer;
  font-size: 0.9rem;
}
.mcel-name {
  margin: 0;
  font-weight: 700;
  font-size: 0.94rem;
}
.mcel-bonus {
  margin: 0;
  padding: 0.2rem 0.45rem;
  border-radius: 6px;
  background: rgba(142, 20, 8, 0.12);
  color: #8e1408;
  font-size: 0.82rem;
  font-weight: 700;
}
.mcel-foot {
  display: flex;
  justify-content: flex-end;
  margin-top: 0.15rem;
}
.mcel-mute {
  border: 0;
  background: transparent;
  color: #5c3a1e;
  font-size: 0.76rem;
  text-decoration: underline;
  cursor: pointer;
}
</style>
