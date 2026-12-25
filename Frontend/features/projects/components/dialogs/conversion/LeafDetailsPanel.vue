<template>
  <div class="forge-sheet">
    <div v-if="currentLeaf && currentGeneratedResult">
      <div class="sheet-header">
        <h3 class="sheet-title">{{ currentLeaf.node.name }}</h3>
        <p class="sheet-path">{{ currentLeaf.path }}</p>
        <p v-if="currentLeaf.goal" class="sheet-goal">
          <strong v-if="(currentLeaf.sliceCount || 1) > 1"
            >Fatia {{ currentLeaf.sliceIndex }}/{{ currentLeaf.sliceCount }}:</strong
          >
          <strong v-else>Escopo:</strong>
          {{ currentLeaf.goal }}
        </p>
      </div>

      <!-- Conta do pacote, como num livro-razão: orçado × forjado -->
      <div class="sheet-ledger" :class="`is-${budgetAlertType}`">
        <div class="ledger-cell">
          <span class="ledger-label">Orçado</span>
          <span class="ledger-value">{{ currentLeaf.node.estimatedHours }}h</span>
        </div>
        <div class="ledger-cell">
          <span class="ledger-label">Forjado</span>
          <span class="ledger-value">
            {{ currentGeneratedResult.generatedHours.toFixed(1) }}h
            <small>({{ currentGeneratedResult.pomodorosGenerated }} 🍅)</small>
          </span>
        </div>
        <div class="ledger-cell">
          <span class="ledger-label">Diferença</span>
          <span class="ledger-value" :class="differenceClass">
            {{ currentGeneratedResult.generatedHours - currentLeaf.node.estimatedHours >= 0 ? '+' : ''
            }}{{ (currentGeneratedResult.generatedHours - currentLeaf.node.estimatedHours).toFixed(1) }}h
            <small>({{ differencePercentage.toFixed(0) }}%)</small>
          </span>
        </div>
        <div v-if="differencePercentage > 20" class="ledger-warning">⚠️ Discrepância detectada</div>
      </div>

      <h4 class="sheet-section">Missões forjadas ({{ currentGeneratedResult.tasks?.length || 0 }})</h4>

      <div class="missions">
        <div
          v-if="!currentGeneratedResult.tasks || currentGeneratedResult.tasks.length === 0"
          class="missions-empty"
        >
          Nenhuma missão forjada
        </div>
        <v-slide-y-transition group>
          <button
            v-for="(task, idx) in currentGeneratedResult.tasks"
            :key="`task-${idx}`"
            type="button"
            class="mission"
            :class="`prio-${task.priority || 3}`"
            @click="emit('task-clicked', task)"
          >
            <div class="mission-head">
              <v-icon
                :icon="`mdi-${getTaskTypeIcon(task.microTaskType)}`"
                size="small"
                class="mission-icon"
              />
              <span class="mission-name">{{ task.name }}</span>
              <span class="mission-pomos">{{ task.pomodorosPlanned || 1 }} 🍅</span>
            </div>
            <div v-if="task.themeTag || task.contextTag" class="mission-tags">
              <span v-if="task.themeTag" class="mission-tag">{{ task.themeTag }}</span>
              <span v-if="task.contextTag" class="mission-tag">{{ task.contextTag }}</span>
            </div>
          </button>
        </v-slide-y-transition>
      </div>
    </div>

    <!-- Enquanto a IA trabalha: a bigorna em uso -->
    <div v-else-if="currentLeaf" class="forging">
      <span class="forging-anvil" :class="{ 'is-working': forging }" aria-hidden="true">⚒️</span>
      <p class="forging-title">
        {{ forging ? 'Forjando as missões de' : failed ? 'Não deu para forjar' : 'Pronto para forjar' }}
        <strong>{{ currentLeaf.node.name }}</strong>
      </p>
      <p v-if="failed && !forging" class="forging-goal">
        Tente de novo ou troque o modelo da IA nos botões abaixo.
      </p>
      <p v-else-if="currentLeaf.goal" class="forging-goal">{{ currentLeaf.goal }}</p>
      <p class="forging-hours">{{ currentLeaf.node.estimatedHours }}h de trabalho neste pacote</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { PropType } from 'vue';
import type { GeneratedTasks, LeafNode } from '~/features/projects/composables/useConversionHelpers';
import { useConversionHelpers } from '~/features/projects/composables/useConversionHelpers';
import type { TaskLike } from '~/models/Task';

defineProps({
  currentLeaf: { type: Object as PropType<LeafNode | null>, default: null },
  currentGeneratedResult: { type: Object as PropType<GeneratedTasks | null>, default: null },
  differencePercentage: { type: Number, required: true },
  differenceClass: { type: String, required: true },
  budgetAlertType: { type: String, required: true },
  /** A IA está gerando as missões do pacote atual */
  forging: { type: Boolean, default: false },
  /** A última geração deste pacote falhou */
  failed: { type: Boolean, default: false },
});

const emit = defineEmits<{
  'task-clicked': [task: TaskLike];
}>();

const { getTaskTypeIcon } = useConversionHelpers();
</script>

<style scoped>
.forge-sheet {
  display: flex;
  flex-direction: column;
  min-height: 220px;
  padding: 1.25rem 1.4rem;
  border: 1px solid rgba(110, 70, 30, 0.35);
  border-radius: 6px;
  background: radial-gradient(
    ellipse at 50% 40%,
    rgba(255, 250, 235, 0.9) 0%,
    rgba(240, 222, 185, 0.85) 100%
  );
  box-shadow:
    inset 0 0 18px rgba(120, 80, 40, 0.22),
    0 3px 10px rgba(60, 35, 10, 0.18);
  color: var(--guild-parchment-ink);
}

.sheet-header {
  margin-bottom: 0.9rem;
}

.sheet-title {
  margin: 0 0 0.15rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.1rem;
  font-weight: 400;
}

.sheet-path {
  margin: 0;
  font-size: 0.75rem;
  color: hsl(25, 25%, 40%);
}

.sheet-goal {
  margin: 0.35rem 0 0;
  font-size: 0.85rem;
}

/* ---------- livro-razão do pacote ---------- */
.sheet-ledger {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 0.4rem;
  padding: 0.55rem 0.7rem;
  border: 1px solid rgba(110, 70, 30, 0.3);
  border-left: 4px solid var(--guild-wax-blue);
  border-radius: 4px;
  background: rgba(255, 252, 242, 0.7);
}

.sheet-ledger.is-warning {
  border-left-color: var(--guild-wax-gold);
}

.sheet-ledger.is-error {
  border-left-color: var(--guild-wax-red);
}

.ledger-cell {
  display: flex;
  flex-direction: column;
}

.ledger-label {
  font-size: 0.68rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: hsl(25, 25%, 42%);
}

.ledger-value {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1rem;
}

.ledger-value small {
  font-family: var(--font-guild-body, sans-serif);
  font-size: 0.7rem;
  opacity: 0.8;
}

.ledger-warning {
  grid-column: 1 / -1;
  font-size: 0.78rem;
  font-weight: 700;
  color: var(--guild-wax-red);
}

/* ---------- missões ---------- */
.sheet-section {
  margin: 1.1rem 0 0.5rem;
  padding-bottom: 0.3rem;
  border-bottom: 1px solid rgba(110, 70, 30, 0.3);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.95rem;
  font-weight: 400;
}

.missions {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  max-height: 500px;
  overflow-y: auto;
  padding: 0.15rem;
}

.missions-empty {
  padding: 0.75rem;
  font-size: 0.8rem;
  color: hsl(25, 25%, 42%);
}

/* cada missão é um bilhete de contrato preso pela faixa de cera da prioridade */
.mission {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
  width: 100%;
  padding: 0.5rem 0.65rem;
  border: 1px solid rgba(110, 70, 30, 0.22);
  border-left: 4px solid var(--prio-color, var(--guild-wax-blue));
  border-radius: 3px;
  background: rgba(255, 253, 246, 0.85);
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  transition:
    transform 0.15s ease,
    box-shadow 0.15s ease;
}

.mission:hover,
.mission:focus-visible {
  transform: translateX(2px);
  box-shadow: 0 2px 6px rgba(60, 35, 10, 0.2);
}

.mission:focus-visible {
  outline: 2px solid var(--guild-wax-gold);
  outline-offset: 1px;
}

.prio-1 {
  --prio-color: var(--guild-wax-red);
}

.prio-2 {
  --prio-color: var(--guild-torch-warmth);
}

.prio-3 {
  --prio-color: var(--guild-wax-blue);
}

.prio-4 {
  --prio-color: var(--guild-wax-green);
}

.mission-head {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
}

.mission-icon {
  flex: none;
  color: hsl(25, 35%, 35%);
}

.mission-name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  font-size: 0.85rem;
  font-weight: 600;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.mission-pomos {
  flex: none;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  background: rgba(110, 70, 30, 0.1);
  font-size: 0.72rem;
}

.mission-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  padding-left: 1.6rem;
}

.mission-tag {
  padding: 0 0.4rem;
  border: 1px solid rgba(110, 70, 30, 0.3);
  border-radius: 3px;
  font-size: 0.68rem;
  color: hsl(25, 30%, 35%);
}

/* ---------- bigorna enquanto forja ---------- */
.forging {
  display: flex;
  flex: 1;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  text-align: center;
}

.forging-anvil {
  font-size: 2.4rem;
  transform-origin: 60% 75%;
}

.forging-anvil.is-working {
  animation: forgeStrike 0.9s ease-in-out infinite;
}

.forging-title {
  margin: 0.5rem 0 0.2rem;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1rem;
}

.forging-goal {
  max-width: 34ch;
  margin: 0 0 0.3rem;
  font-size: 0.82rem;
  color: hsl(25, 30%, 35%);
}

.forging-hours {
  margin: 0;
  font-size: 0.75rem;
  color: hsl(25, 25%, 45%);
}

@keyframes forgeStrike {
  0%,
  100% {
    transform: rotate(0deg);
  }
  40% {
    transform: rotate(-22deg);
  }
  55% {
    transform: rotate(4deg) translateY(1px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .forging-anvil.is-working {
    animation: none;
  }
}
</style>
