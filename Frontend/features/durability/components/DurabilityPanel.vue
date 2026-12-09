<template>
  <section
    v-if="state && state.enabled"
    class="durability-panel"
    :class="{ 'is-compact': compact, 'is-damaged': state.damaged }"
    aria-label="Durabilidade da base"
  >
    <div class="durability-header">
      <div class="armor-box" :class="{ 'is-dented': state.damaged }">
        <span class="armor-icon" aria-hidden="true">{{ state.damaged ? '🛡️💥' : '🛡️' }}</span>
        <div>
          <p class="armor-title">
            Armadura da base: <strong>{{ state.value }}%</strong>
          </p>
          <p v-if="state.damaged" class="armor-warning" role="status">
            Armadura avariada (abaixo de 40%): missões profundas rendem metade do XP.
          </p>
          <p v-else class="armor-subtitle">
            Manutenção da base firme. Reforce os pilares com Upkeeps e rotina.
          </p>
        </div>
      </div>

      <button
        v-if="state.damaged && !state.bypassToday"
        type="button"
        class="dur-btn is-bypass"
        :disabled="busy"
        @click="emit('bypass')"
      >
        Dispensar penalidade hoje
      </button>
      <span v-else-if="state.damaged && state.bypassToday" class="bypass-badge">
        Penalidade dispensada hoje
      </span>
    </div>

    <div class="medallions" role="list" aria-label="Pilares da Durabilidade">
      <div v-for="p in PILLAR_LIST" :key="p.key" class="medallion" role="listitem">
        <div class="brass-ring">
          <div class="gem-track">
            <div
              class="gem-fill"
              :class="`is-${p.key}`"
              :style="{ height: `${pillarPercent(p.key)}%` }"
            />
          </div>
          <span class="gem-value">{{ pillarPercent(p.key) }}</span>
        </div>
        <span class="medallion-label">{{ p.label }}</span>
        <span v-if="state.pillars[p.key]?.calibrating" class="calibrating-note">calibrando</span>
      </div>
    </div>

    <div v-if="!state.sleepAnsweredToday" class="sleep-checkin">
      <span class="checkin-label">Como foi seu sono?</span>
      <div class="checkin-actions">
        <button
          type="button"
          class="dur-btn"
          :disabled="busy"
          @click="emit('sleep', 'good')"
        >
          Bem
        </button>
        <button
          type="button"
          class="dur-btn"
          :disabled="busy"
          @click="emit('sleep', 'ok')"
        >
          Mais ou menos
        </button>
        <button
          type="button"
          class="dur-btn"
          :disabled="busy"
          @click="emit('sleep', 'bad')"
        >
          Mal
        </button>
      </div>
    </div>

    <div v-if="state.debt" class="callout is-debt" role="status">
      <p class="callout-title">Dívida de manutenção: hora de reforçar a base</p>
      <ul class="debt-list">
        <li v-for="(item, idx) in state.debt.suggestions" :key="idx">
          <span>{{ PILLAR_NAMES[item.pillar] }}: {{ item.title }}</span>
        </li>
      </ul>
    </div>

    <p v-else-if="state.noDataDays" class="no-data-note" role="status">
      Sem dados há {{ state.noDataDays }} dias — registre seu sono ou conclua um Upkeep para
      calibrar os pilares.
    </p>
  </section>
</template>

<script setup lang="ts">
import type {
  DurabilityPillar,
  DurabilityState,
  SleepAnswer,
} from '~/composables/useDurability';

const props = defineProps<{
  state: DurabilityState | null;
  compact?: boolean;
  busy?: boolean;
}>();

const emit = defineEmits<{
  sleep: [answer: SleepAnswer];
  bypass: [];
}>();

const PILLAR_LIST: Array<{ key: DurabilityPillar; label: string }> = [
  { key: 'sleep', label: 'Sono' },
  { key: 'food', label: 'Alimentação' },
  { key: 'order', label: 'Ordem' },
];

const PILLAR_NAMES: Record<DurabilityPillar, string> = {
  sleep: 'Sono',
  food: 'Alimentação',
  order: 'Ordem',
};

const pillarPercent = (key: DurabilityPillar) =>
  Math.min(100, Math.max(0, Math.round(props.state?.pillars?.[key]?.value ?? 70)));
</script>

<style scoped>
.durability-panel {
  border: 1px solid rgba(180, 140, 70, 0.35);
  border-radius: 10px;
  padding: 12px 14px;
  background: rgba(30, 24, 18, 0.45);
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.durability-panel.is-damaged {
  border-color: rgba(217, 119, 6, 0.65);
}

.durability-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.armor-box {
  display: flex;
  align-items: center;
  gap: 10px;
}

.armor-icon {
  font-size: 1.4rem;
}

.armor-title {
  margin: 0;
  font-size: 0.92rem;
}

.armor-subtitle,
.armor-warning,
.no-data-note {
  margin: 2px 0 0;
  font-size: 0.78rem;
  opacity: 0.85;
}

.armor-warning {
  color: #fbbf24;
  opacity: 1;
}

.medallions {
  display: flex;
  justify-content: space-around;
  gap: 12px;
}

.medallion {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
}

.brass-ring {
  position: relative;
  width: 48px;
  height: 48px;
  border-radius: 50%;
  border: 2px solid #c9a252;
  background: rgba(18, 15, 12, 0.8);
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
}

.gem-track {
  position: absolute;
  inset: 3px;
  border-radius: 50%;
  overflow: hidden;
  display: flex;
  align-items: flex-end;
}

.gem-fill {
  width: 100%;
  transition: height 0.25s ease;
}

.gem-fill.is-sleep {
  background: rgba(96, 165, 250, 0.65);
}

.gem-fill.is-food {
  background: rgba(74, 222, 128, 0.65);
}

.gem-fill.is-order {
  background: rgba(251, 191, 36, 0.65);
}

.gem-value {
  position: relative;
  z-index: 1;
  font-size: 0.76rem;
  font-weight: 700;
}

.medallion-label {
  font-size: 0.76rem;
}

.calibrating-note {
  font-size: 0.68rem;
  opacity: 0.7;
}

.sleep-checkin {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 6px;
  border-top: 1px solid rgba(255, 255, 255, 0.08);
}

.checkin-label {
  font-size: 0.82rem;
}

.checkin-actions {
  display: flex;
  gap: 6px;
}

.dur-btn {
  cursor: pointer;
  border: 1px solid rgba(201, 162, 82, 0.5);
  background: rgba(201, 162, 82, 0.14);
  color: inherit;
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 0.78rem;
}

.dur-btn:disabled {
  cursor: not-allowed;
  opacity: 0.55;
}

.bypass-badge {
  font-size: 0.75rem;
  opacity: 0.85;
}

.callout.is-debt {
  border-radius: 8px;
  padding: 8px 10px;
  background: rgba(217, 119, 6, 0.14);
  font-size: 0.8rem;
}

.callout-title {
  margin: 0 0 4px;
  font-weight: 600;
}

.debt-list {
  margin: 0;
  padding-left: 16px;
}
</style>
