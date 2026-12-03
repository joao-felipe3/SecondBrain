<template>
  <div class="ledger">
    <button type="button" class="ledger-header" :aria-expanded="expanded" @click="expanded = !expanded">
      <span class="ledger-title">📜 Pacotes da onda</span>
      <v-icon size="18" class="ledger-chevron" :class="{ 'is-closed': !expanded }">
        mdi-chevron-down
      </v-icon>
    </button>

    <v-expand-transition>
      <ol v-show="expanded" class="ledger-list">
        <li
          v-for="(leaf, idx) in leafNodes"
          :key="idx"
          class="ledger-row"
          :class="{
            'is-done': idx < currentIndex,
            'is-current': idx === currentIndex,
          }"
        >
          <!-- Selo: ouro forjado, azul na bigorna, anel vazio aguardando -->
          <span class="ledger-seal" aria-hidden="true">
            <span v-if="idx < currentIndex">✓</span>
            <span v-else-if="idx === currentIndex" class="ledger-hammer">⚒</span>
          </span>
          <div class="ledger-text">
            <div class="ledger-name" :title="leaf.path">{{ leaf.path }}</div>
            <div class="ledger-meta">
              {{ leaf.node.estimatedHours }}h →
              {{ leaf.generatedTasks ? missionsLabel(leaf.generatedTasks.length) : 'a forjar' }}
              {{ leaf.generatedHours ? `(${leaf.generatedHours.toFixed(1)}h)` : '' }}
            </div>
          </div>
        </li>
      </ol>
    </v-expand-transition>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import type { PropType } from 'vue';
import type { LeafNode } from '~/features/projects/composables/useConversionHelpers';

defineProps({
  leafNodes: { type: Array as PropType<LeafNode[]>, required: true },
  currentIndex: { type: Number, required: true },
});

const expanded = ref(true);
const missionsLabel = (count: number) => `${count} ${count === 1 ? 'missão' : 'missões'}`;
</script>

<style scoped>
.ledger {
  display: flex;
  flex-direction: column;
}

.ledger-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 0 0 0.4rem;
  margin-bottom: 0.5rem;
  border: none;
  border-bottom: 2px solid rgba(110, 70, 30, 0.35);
  background: none;
  cursor: pointer;
  color: var(--guild-parchment-ink);
}

.ledger-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
}

.ledger-chevron {
  transition: transform 0.15s ease;
}

.ledger-chevron.is-closed {
  transform: rotate(-90deg);
}

.ledger-list {
  list-style: none;
  margin: 0;
  padding: 0.35rem;
  max-height: 600px;
  overflow-y: auto;
  border: 1px solid rgba(110, 70, 30, 0.3);
  border-radius: 6px;
  background: rgba(255, 248, 230, 0.55);
  box-shadow: inset 0 0 10px rgba(120, 80, 40, 0.15);
}

.ledger-row {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  padding: 0.45rem 0.5rem;
  border-radius: 4px;
  color: hsl(25, 35%, 30%);
}

.ledger-row + .ledger-row {
  border-top: 1px dashed rgba(110, 70, 30, 0.25);
}

.ledger-row.is-current {
  background: rgba(59, 100, 170, 0.1);
  color: var(--guild-parchment-ink);
}

.ledger-row.is-done {
  color: hsl(25, 25%, 40%);
}

.ledger-seal {
  flex: none;
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 1.5px dashed rgba(110, 70, 30, 0.45);
  font-size: 0.75rem;
  font-weight: 700;
}

.is-done .ledger-seal {
  border: none;
  color: hsl(45, 90%, 92%);
  background:
    radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.45), transparent 55%), var(--guild-wax-gold);
  box-shadow: inset 0 -1px 2px rgba(0, 0, 0, 0.35);
}

.is-current .ledger-seal {
  border: none;
  color: #fff;
  background:
    radial-gradient(circle at 35% 30%, rgba(255, 255, 255, 0.45), transparent 55%), var(--guild-wax-blue);
  box-shadow: inset 0 -1px 2px rgba(0, 0, 0, 0.35);
}

.ledger-hammer {
  display: inline-block;
  transform-origin: 70% 70%;
  animation: ledgerHammer 0.9s ease-in-out infinite;
}

.ledger-text {
  min-width: 0;
}

.ledger-name {
  overflow: hidden;
  font-size: 0.8rem;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.ledger-meta {
  font-size: 0.72rem;
  opacity: 0.85;
}

@keyframes ledgerHammer {
  0%,
  100% {
    transform: rotate(0deg);
  }
  45% {
    transform: rotate(-28deg);
  }
  60% {
    transform: rotate(6deg);
  }
}
</style>
