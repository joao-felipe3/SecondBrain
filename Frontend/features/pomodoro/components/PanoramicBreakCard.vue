<template>
  <aside
    class="pan-card"
    :class="{ 'has-overlay': overlayOpen }"
    aria-label="Pausa Limpa e Visão Panorâmica"
  >
    <div class="pan-section">
      <div class="pan-head">
        <strong>🌿 Expansão do Campo Visual (20–30s)</strong>
        <span v-if="done" class="pan-done">✓ Feito</span>
      </div>
      <p class="pan-hint">
        Olhe pela janela ou para um ponto distante e relaxe o foco periférico.
      </p>
      <div class="pan-row">
        <button type="button" class="pan-btn" @click="overlayOpen = true">
          {{
            done
              ? `Repetir visão panorâmica (${durationSeconds}s)`
              : `Abrir visão panorâmica (${durationSeconds}s)`
          }}
        </button>
      </div>
    </div>

    <div v-if="blockedDomains.length" class="pan-section pan-clean">
      <strong>🛡️ Pausa Limpa</strong>
      <p class="pan-hint">Evite redes sociais na pausa para não fragmentar a dopamina:</p>
      <div class="pan-domains">
        <span v-for="d in blockedDomains" :key="d" class="pan-pill">{{ d }}</span>
      </div>
      <p v-if="detectedDomain" class="pan-warn" role="status">
        Aviso gentil: domínio de pausa detectado ({{ detectedDomain }}). Volte ao descanso visual.
      </p>
    </div>

    <PanoramicVisionOverlay
      v-if="overlayOpen"
      :duration-seconds="durationSeconds"
      @done="onDone"
      @close="overlayOpen = false"
    />
  </aside>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import PanoramicVisionOverlay from './PanoramicVisionOverlay.vue';

withDefaults(
  defineProps<{
    blockedDomains: string[];
    detectedDomain?: string | null;
    durationSeconds?: number;
  }>(),
  {
    detectedDomain: null,
    durationSeconds: 25,
  },
);

const overlayOpen = ref(false);
const done = ref(false);

function onDone() {
  done.value = true;
  overlayOpen.value = false;
}
</script>

<style scoped>
.pan-card {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  padding: 0.7rem 0.9rem;
  border-radius: 10px;
  border: 1px solid rgba(212, 175, 55, 0.35);
  background: rgba(20, 12, 8, 0.88);
  color: #f4e4bc;
  font-size: 0.8rem;
  max-width: 420px;
}
.pan-section {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}
.pan-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: #ffd66b;
}
.pan-done {
  color: #a8e6b4;
  font-weight: 700;
}
.pan-hint {
  margin: 0;
  font-size: 0.74rem;
  color: rgba(244, 228, 188, 0.8);
}
.pan-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.pan-btn {
  padding: 0.28rem 0.7rem;
  border-radius: 6px;
  border: 1px solid #d4af37;
  background: #8b4513;
  color: #fff3d6;
  font-size: 0.76rem;
  cursor: pointer;
}
.pan-domains {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}
.pan-pill {
  padding: 0.1rem 0.45rem;
  border-radius: 6px;
  border: 1px solid rgba(212, 175, 55, 0.25);
  background: rgba(255, 255, 255, 0.05);
  font-size: 0.72rem;
}
.pan-warn {
  margin: 0.2rem 0 0;
  padding: 0.3rem 0.5rem;
  border-radius: 6px;
  background: rgba(180, 90, 30, 0.3);
  border: 1px solid rgba(255, 190, 110, 0.5);
  color: #ffe0a3;
  font-size: 0.74rem;
}
</style>
