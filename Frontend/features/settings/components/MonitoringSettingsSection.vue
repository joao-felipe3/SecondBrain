<template>
  <div class="monitoring-settings">
    <h3 class="cfg-heading">Vigília e privacidade</h3>
    <v-checkbox
      v-model="monitoringEnabled"
      label="Ativar monitoramento assistido (opt-in)"
      hint="Pergunta periodicamente em que você está e aceita sinais do app ou do futuro Guardião do OS."
      persistent-hint
      :color="accent"
    />
    <v-checkbox
      v-model="monitoringPaused"
      label="Pausar captura temporariamente"
      :disabled="!monitoringEnabled"
      :color="accent"
    />

    <div class="cfg-field">
      <label class="cfg-label">
        Intervalo do prompt discreto: <strong>{{ monitoringIntervalMinutes }} min</strong>
      </label>
      <v-slider
        v-model="monitoringIntervalMinutes"
        :min="5"
        :max="240"
        :step="5"
        :color="accent"
        :disabled="!monitoringEnabled"
        hide-details
      />
    </div>

    <div class="cfg-field">
      <label class="cfg-label">
        Cota diária de classificação por IA: <strong>{{ monitoringAiMaxPerDay }}</strong>
      </label>
      <v-slider
        v-model="monitoringAiMaxPerDay"
        :min="0"
        :max="500"
        :step="5"
        :color="accent"
        :disabled="!monitoringEnabled"
        hide-details
      />
    </div>

    <div class="cfg-field">
      <label class="cfg-label">
        Distrações seguidas para sugerir retomada: <strong>{{ distractionStreakThreshold }}</strong>
      </label>
      <v-slider
        v-model="distractionStreakThreshold"
        :min="1"
        :max="10"
        :step="1"
        :color="accent"
        :disabled="!monitoringEnabled"
        hide-details
      />
    </div>

    <div class="ema-settings-box mt-4">
      <v-checkbox
        v-model="emaEnabled"
        label="Ativar check-in ultrarrápido EMA (5–10s)"
        hint="Permite registrar 2 dimensões subjetivas em 2 cliques e cruzar com seu foco."
        persistent-hint
        :disabled="!monitoringEnabled"
        :color="accent"
      />
      <div class="ema-dim-row">
        <span class="cfg-label">2 dimensões do check-in:</span>
        <div class="ema-dim-chips">
          <button
            v-for="dim in EMA_OPTIONS"
            :key="dim.key"
            type="button"
            class="ema-dim-chip"
            :class="{ 'is-selected': emaQuestions.includes(dim.key) }"
            :disabled="!monitoringEnabled || !emaEnabled"
            @click="toggleEmaDimension(dim.key)"
          >
            {{ dim.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="privacy-rules-box mt-4">
      <h4 class="cfg-subheading">Allowlist / Denylist por padrão</h4>
      <p class="cfg-note">
        Desmarcar <strong>Gravar?</strong> descarta o sinal antes de salvar. Desmarcar
        <strong>Enviar à IA?</strong> mantém o registro apenas local.
      </p>

      <div class="rule-form">
        <input
          v-model="draftPattern"
          type="text"
          class="rule-input"
          placeholder="Ex.: bank.com, vscode, youtube.com"
          aria-label="Padrão da regra"
        />
        <select v-model="draftMatchType" class="rule-select" aria-label="Tipo de correspondência">
          <option value="domain">Domínio</option>
          <option value="app">App</option>
          <option value="keyword">Palavra-chave</option>
        </select>
        <label class="rule-check">
          <input v-model="draftRecordSignal" type="checkbox" />
          <span>Gravar?</span>
        </label>
        <label class="rule-check">
          <input v-model="draftAllowAi" type="checkbox" :disabled="!draftRecordSignal" />
          <span>Enviar à IA?</span>
        </label>
        <select
          v-model="draftForcedLabel"
          class="rule-select"
          :disabled="!draftRecordSignal"
          aria-label="Rótulo fixo opcional"
        >
          <option value="">Sem rótulo fixo</option>
          <option value="productive">Produtivo</option>
          <option value="neutral">Neutro</option>
          <option value="distracted">Distração</option>
        </select>
        <button type="button" class="rule-add-btn" :disabled="!draftPattern.trim()" @click="addRule">
          + Adicionar regra
        </button>
      </div>

      <ul v-if="rules.length" class="rule-list mt-3">
        <li v-for="rule in rules" :key="rule._id" class="rule-item">
          <div>
            <strong>{{ rule.pattern }}</strong>
            <span class="rule-meta">
              ({{ rule.matchType }}) ·
              {{ rule.recordSignal ? 'Gravar: sim' : 'Denylist (não gravar)' }} ·
              {{ rule.allowAi ? 'IA: sim' : 'IA: não' }}
              <template v-if="rule.forcedLabel"> · Rótulo: {{ rule.forcedLabel }}</template>
            </span>
          </div>
          <button
            type="button"
            class="rule-remove"
            :aria-label="`Remover regra ${rule.pattern}`"
            @click="removePrivacyRule(rule._id)"
          >
            Remover
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue';
import type { EmaQuestionKey } from '~/composables/useSettings';
import {
  useMonitoring,
  type PrivacyMatchType,
  type SignalClassification,
} from '~/composables/useMonitoring';

const monitoringEnabled = defineModel<boolean>('monitoringEnabled', { default: false });
const monitoringPaused = defineModel<boolean>('monitoringPaused', { default: false });
const monitoringIntervalMinutes = defineModel<number>('monitoringIntervalMinutes', { default: 30 });
const monitoringAiMaxPerDay = defineModel<number>('monitoringAiMaxPerDay', { default: 20 });
const distractionStreakThreshold = defineModel<number>('distractionStreakThreshold', { default: 2 });
const emaEnabled = defineModel<boolean>('emaEnabled', { default: false });
const emaQuestions = defineModel<EmaQuestionKey[]>('emaQuestions', {
  default: () => ['energy', 'anxiety'],
});

const EMA_OPTIONS: Array<{ key: EmaQuestionKey; label: string }> = [
  { key: 'energy', label: 'Energia' },
  { key: 'anxiety', label: 'Ansiedade' },
  { key: 'mood', label: 'Humor' },
  { key: 'clarity', label: 'Clareza' },
];

function toggleEmaDimension(key: EmaQuestionKey) {
  const cur = [...emaQuestions.value];
  if (cur.includes(key)) {
    if (cur.length <= 1) return;
    emaQuestions.value = cur.filter((k) => k !== key);
    return;
  }
  const next = cur.length >= 2 ? [cur[1]!, key] : [...cur, key];
  emaQuestions.value = next;
}

const props = defineProps<{
  active: boolean;
  accent: string;
}>();

const { rules, rulesLoaded, loadRules, savePrivacyRule, removePrivacyRule } = useMonitoring();

const draftPattern = ref('');
const draftMatchType = ref<PrivacyMatchType>('domain');
const draftRecordSignal = ref(true);
const draftAllowAi = ref(true);
const draftForcedLabel = ref<'' | SignalClassification>('');

watch(
  () => props.active,
  (isActive) => {
    if (isActive && !rulesLoaded.value) {
      void loadRules();
    }
  },
  { immediate: true },
);

async function addRule() {
  const pattern = draftPattern.value.trim();
  if (!pattern) return;
  await savePrivacyRule({
    pattern,
    matchType: draftMatchType.value,
    recordSignal: draftRecordSignal.value,
    allowAi: draftRecordSignal.value ? draftAllowAi.value : false,
    forcedLabel: draftRecordSignal.value && draftForcedLabel.value ? draftForcedLabel.value : null,
  });
  draftPattern.value = '';
  draftForcedLabel.value = '';
}
</script>

<style scoped>
.cfg-subheading {
  margin: 0 0 6px;
  font-size: 0.9rem;
}
.rule-form {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}
.rule-input,
.rule-select {
  padding: 5px 8px;
  border-radius: 6px;
  border: 1px solid rgba(212, 165, 55, 0.3);
  background: rgba(0, 0, 0, 0.25);
  color: inherit;
  font-size: 0.8rem;
}
.rule-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8rem;
}
.rule-list {
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.rule-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 6px;
  background: rgba(0, 0, 0, 0.22);
  font-size: 0.78rem;
}
.rule-meta {
  opacity: 0.8;
  margin-left: 6px;
}
.rule-remove {
  font-size: 0.74rem;
  color: #fca5a5;
}
.rule-add-btn {
  padding: 6px 12px;
  border-radius: 6px;
  border: 1px solid rgba(212, 165, 55, 0.7);
  background: rgba(212, 165, 55, 0.24);
  color: #f5ebd6;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
  transition:
    background 0.15s ease,
    opacity 0.15s ease;
}
.rule-add-btn:hover:not(:disabled) {
  background: rgba(212, 165, 55, 0.38);
}
.rule-add-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}
.ema-dim-row {
  margin-top: 8px;
}
.ema-dim-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
}
.ema-dim-chip {
  padding: 4px 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.22);
  font-size: 0.78rem;
}
.ema-dim-chip.is-selected {
  border-color: #d4a537;
  background: rgba(212, 165, 55, 0.22);
  font-weight: 700;
}
</style>
