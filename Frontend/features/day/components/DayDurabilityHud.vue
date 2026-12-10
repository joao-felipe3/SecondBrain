<template>
  <div class="gems" role="group" aria-label="Pilares da Durabilidade">
    <button
      v-if="state?.enabled"
      type="button"
      class="gems-trigger"
      :class="{ 'is-damaged': state.damaged }"
      :title="`Armadura da base: ${state.value}% (clique para abrir)`"
      @click="open = true"
    >
      <span v-for="gem in GEMS" :key="gem.id" class="gem is-active">
        <span class="gem-fill" :style="{ height: `${pillarPct(gem.id)}%` }" />
        <span class="gem-icon" aria-hidden="true">{{ gem.icon }}</span>
      </span>
      <span class="armor-chip">{{ state.damaged ? '🛡️💥' : '🛡️' }} {{ state.value }}%</span>
    </button>

    <template v-else>
      <span
        v-for="gem in GEMS"
        :key="gem.id"
        class="gem"
        :title="`${gem.label}: Durabilidade desligada`"
      >
        <span aria-hidden="true">{{ gem.icon }}</span>
      </span>
    </template>

    <div
      v-if="open && state?.enabled"
      class="dur-modal-backdrop"
      role="dialog"
      aria-label="Durabilidade da base"
      @click.self="open = false"
    >
      <div class="dur-modal-card">
        <button type="button" class="dur-modal-close" aria-label="Fechar" @click="open = false">
          ✕
        </button>
        <DurabilityPanel :state="state" :busy="busy" @sleep="recordSleep" @bypass="bypass" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import DurabilityPanel from '~/features/durability/components/DurabilityPanel.vue';
import { useDurability, type DurabilityPillar } from '~/composables/useDurability';

const GEMS: Array<{ id: DurabilityPillar; label: string; icon: string }> = [
  { id: 'sleep', label: 'Sono', icon: '🌙' },
  { id: 'food', label: 'Alimentação', icon: '🍞' },
  { id: 'order', label: 'Ordem', icon: '🧹' },
];

const open = ref(false);
const { state, busy, recordSleep, bypass } = useDurability();
const pillarPct = (id: DurabilityPillar) =>
  Math.min(100, Math.max(0, Math.round(state.value?.pillars?.[id]?.value ?? 70)));
</script>

<style scoped>
.gems {
  position: absolute;
  /* três colunas iguais: o centro de cada coluna cai no centro de cada aro pintado na placa */
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  place-items: center;
  box-sizing: border-box;
}

.gems-trigger {
  cursor: pointer;
  position: relative;
  display: grid;
  grid-column: 1 / -1;
  grid-template-columns: subgrid;
  place-items: center;
  width: 100%;
  height: 100%;
  border: 0;
  background: transparent;
  color: inherit;
  padding: 0;
}

.gems-trigger.is-damaged {
  filter: drop-shadow(0 0 0.35cqw rgba(251, 191, 36, 0.7));
}

.gem {
  position: relative;
  display: grid;
  place-items: center;
  width: 1.75cqw;
  height: 1.75cqw;
  box-sizing: border-box;
  border-radius: 50%;
  font-size: 1.05cqw;
  line-height: 1;
  opacity: 0.55;
  filter: grayscale(0.4);
  overflow: hidden;
}

.gem.is-active {
  opacity: 1;
  filter: none;
  border: 1.5px solid #c9a252;
  background: rgba(18, 14, 10, 0.72);
}

.gem-fill {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: rgba(201, 162, 82, 0.45);
}

.gem-icon {
  position: relative;
  z-index: 1;
}

.armor-chip {
  position: absolute;
  top: 100%;
  left: 50%;
  transform: translateX(-50%);
  font-size: max(10px, 0.75cqw);
  font-weight: 700;
  white-space: nowrap;
}

.dur-modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 2600;
  background: rgba(10, 10, 14, 0.72);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 16px;
}

.dur-modal-card {
  position: relative;
  width: min(440px, 100%);
  background: #1e1b18;
  color: #f4efe6;
  border-radius: 12px;
  padding: 14px;
}

.dur-modal-close {
  position: absolute;
  top: 8px;
  right: 10px;
  cursor: pointer;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 1rem;
}
</style>
