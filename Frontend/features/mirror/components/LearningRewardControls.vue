<template>
  <!-- Controles de feature flags e pesos da função de recompensa do aprendizado (Fase 16, item 16, ADR-048). -->
  <div class="reward-controls" :class="`reward-controls--${tone}`">
    <p class="rc-intro">
      Escolha quais sinais ensinam o destaque de “O que ajuda quando você trava?” e o peso de cada um. Só
      a resposta explícita começa ligada.
    </p>

    <ul class="rc-list">
      <li v-for="key in REWARD_SIGNAL_KEYS" :key="key" class="rc-item">
        <div class="rc-head">
          <label class="rc-toggle">
            <input
              type="checkbox"
              :checked="normalized[key].enabled"
              :disabled="busy"
              :data-testid="`reward-flag-${key}`"
              @change="onToggle(key, ($event.target as HTMLInputElement).checked)"
            />
            <span class="rc-badge" aria-hidden="true">{{ REWARD_SIGNAL_META[key].badge }}</span>
            <strong>{{ REWARD_SIGNAL_META[key].label }}</strong>
          </label>
          <span v-if="signals" class="rc-count" :data-testid="`reward-count-${key}`">
            {{ signals[key] }} {{ signals[key] === 1 ? 'registro' : 'registros' }}
          </span>
        </div>
        <p class="rc-hint">{{ REWARD_SIGNAL_META[key].hint }}</p>
        <label class="rc-weight">
          <span>Peso: {{ normalized[key].weight }}%</span>
          <input
            type="range"
            min="0"
            max="200"
            step="10"
            :value="normalized[key].weight"
            :disabled="busy || !normalized[key].enabled"
            :aria-label="`Peso de ${REWARD_SIGNAL_META[key].label}`"
            :data-testid="`reward-weight-${key}`"
            @change="onWeight(key, Number(($event.target as HTMLInputElement).value))"
          />
        </label>
      </li>
    </ul>

    <p v-if="!anyActive" class="rc-warn" role="status">
      Sem nenhum sinal ativo, o destaque volta para a ordem fixa.
    </p>

    <div v-if="!isDefault" class="rc-footer">
      <button
        type="button"
        class="rc-reset"
        :disabled="busy"
        data-testid="reward-reset"
        @click="emit('reset')"
      >
        Restaurar padrão
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { LearningRewardConfig, RewardSignalKey } from '~/composables/useSettings';
import {
  REWARD_SIGNAL_KEYS,
  REWARD_SIGNAL_META,
  isDefaultRewardConfig,
  normalizeRewardConfig,
  type RewardSignalsSummary,
} from '~/features/mirror/utils/startHelp';

const props = withDefaults(
  defineProps<{
    config?: Partial<LearningRewardConfig> | null;
    signals?: RewardSignalsSummary | null;
    busy?: boolean;
    tone?: 'dark' | 'light';
  }>(),
  { config: null, signals: null, busy: false, tone: 'dark' },
);

const emit = defineEmits<{
  update: [patch: Partial<LearningRewardConfig>];
  reset: [];
}>();

const normalized = computed(() => normalizeRewardConfig(props.config));
const isDefault = computed(() => isDefaultRewardConfig(normalized.value));
const anyActive = computed(() =>
  REWARD_SIGNAL_KEYS.some((key) => normalized.value[key].enabled && normalized.value[key].weight > 0),
);

function onToggle(key: RewardSignalKey, enabled: boolean) {
  emit('update', { [key]: { ...normalized.value[key], enabled } });
}

function onWeight(key: RewardSignalKey, weight: number) {
  emit('update', { [key]: { ...normalized.value[key], weight } });
}
</script>

<style scoped>
.reward-controls {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}
.rc-intro,
.rc-hint,
.rc-warn {
  margin: 0;
  font-size: 0.85rem;
  line-height: 1.4;
}
.rc-list {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.rc-item {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.65rem 0.75rem;
  border-radius: 6px;
}
.rc-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0.35rem 0.75rem;
}
.rc-toggle {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  cursor: pointer;
}
.rc-toggle input[type='checkbox'] {
  width: 1.05rem;
  height: 1.05rem;
  min-height: 0;
  margin: 0;
  accent-color: #8b4513;
}
.rc-badge {
  display: inline-flex;
  justify-content: center;
  align-items: center;
  width: 1.25rem;
  height: 1.25rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 700;
}
.rc-count {
  font-size: 0.8rem;
  font-variant-numeric: tabular-nums;
}
.rc-weight {
  display: flex;
  align-items: center;
  gap: 0.6rem;
  font-size: 0.82rem;
  font-variant-numeric: tabular-nums;
}
.rc-weight span {
  min-width: 6.2rem;
}
.rc-weight input[type='range'] {
  flex: 1;
  min-height: 28px;
  padding: 0;
  border: 0;
  background: transparent;
  accent-color: #d9a441;
}
.rc-footer {
  display: flex;
  justify-content: flex-end;
}
.rc-reset {
  min-height: 34px;
  padding: 0 0.7rem;
  border-radius: 6px;
  font: inherit;
  font-size: 0.84rem;
  cursor: pointer;
}
.rc-reset:disabled {
  opacity: 0.55;
  cursor: default;
}

/* Tema escuro (Evolução / Espelho) */
.reward-controls--dark .rc-intro,
.reward-controls--dark .rc-hint,
.reward-controls--dark .rc-count {
  color: #c9bfb6;
}
.reward-controls--dark .rc-item {
  border: 1px solid #4d444c;
  background: #2b2428;
}
.reward-controls--dark .rc-badge {
  background: #3d3138;
  color: #ffd98a;
}
.reward-controls--dark .rc-warn {
  color: #ffd98a;
}
.reward-controls--dark .rc-reset {
  border: 1px solid #8a7a62;
  background: transparent;
  color: #ffe19a;
}

/* Tema claro (Configurações em pergaminho) */
.reward-controls--light .rc-intro,
.reward-controls--light .rc-hint,
.reward-controls--light .rc-count {
  color: #5c4328;
}
.reward-controls--light .rc-item {
  border: 1px solid rgba(139, 69, 19, 0.25);
  background: rgba(255, 250, 236, 0.75);
}
.reward-controls--light .rc-badge {
  background: rgba(139, 69, 19, 0.14);
  color: #5a2806;
}
.reward-controls--light .rc-weight input[type='range'] {
  accent-color: #8b4513;
}
.reward-controls--light .rc-warn {
  color: #8b2615;
}
.reward-controls--light .rc-reset {
  border: 1px solid #8b4513;
  background: rgba(255, 252, 242, 0.9);
  color: #3a1c08;
}
</style>
