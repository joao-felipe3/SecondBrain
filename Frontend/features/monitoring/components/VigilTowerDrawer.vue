<template>
  <Teleport to="body">
    <Transition name="vigil-slide">
      <div v-if="drawerOpen" class="vigil-backdrop" role="presentation" @click.self="closeDrawer">
        <aside
          class="vigil-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Torre de Vigília"
          @keydown.esc="closeDrawer"
        >
          <header class="vigil-header">
            <div>
              <h2 class="vigil-title">Torre de Vigília</h2>
              <p class="vigil-subtitle">Registros da sentinela, leitura do oráculo e ajustes locais.</p>
            </div>
            <button
              type="button"
              class="vigil-close-btn"
              aria-label="Fechar Torre de Vigília"
              @click="closeDrawer"
            >
              ✕
            </button>
          </header>

          <nav class="vigil-tabs" aria-label="Abas da Torre de Vigília">
            <button
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === 'signals' }"
              @click="activeTab = 'signals'"
            >
              Sinais &amp; IA
            </button>
            <button
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === 'ifthen' }"
              @click="activeTab = 'ifthen'"
            >
              Regras Se-Então
            </button>
            <button
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === 'guardian' }"
              @click="activeTab = 'guardian'"
            >
              Guardião
            </button>
            <button
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === 'contract' }"
              @click="activeTab = 'contract'"
            >
              Contrato
            </button>
            <button
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === 'week' }"
              @click="activeTab = 'week'"
            >
              Semana
            </button>
            <button
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === 'ema' }"
              @click="activeTab = 'ema'"
            >
              EMA &amp; Correlações
            </button>
          </nav>

          <div class="vigil-body">
            <IfThenRulesTab v-if="activeTab === 'ifthen'" />
            <DopamineSourcesTab v-else-if="activeTab === 'guardian'" />
            <FocusContractTab v-else-if="activeTab === 'contract'" />
            <GuardianWeekTab v-else-if="activeTab === 'week'" />
            <EmaSummaryTab v-else-if="activeTab === 'ema'" />
            <template v-else>
              <div class="vigil-toolbar">
                <label class="vigil-rule-toggle">
                  <input v-model="createLocalRule" type="checkbox" />
                  <span>Criar regra local ao corrigir (não gastar IA)</span>
                </label>
                <button type="button" class="vigil-refresh-btn" @click="loadSignals()">Atualizar</button>
              </div>

              <p v-if="!signals.length" class="vigil-empty">
                Nenhum pergaminho registrado ainda hoje. Use a sentinela para anotar seu contexto.
              </p>

              <ul v-else class="vigil-signal-list">
                <li v-for="sig in signals" :key="sig._id" class="vigil-signal-card">
                  <div class="vigil-signal-top">
                    <span class="vigil-badge" :class="`is-${sig.classification}`">
                      {{ labelOf(sig.classification) }}
                    </span>
                    <span class="vigil-source">{{ sourceLabel(sig.classificationSource) }}</span>
                    <span class="vigil-time">{{ formatTime(sig.occurredAt) }}</span>
                  </div>

                  <p class="vigil-signal-text">{{ sig.sanitizedText }}</p>

                  <p v-if="sig.appOrSite || sig.extractedHost" class="vigil-signal-meta">
                    Contexto: <strong>{{ sig.appOrSite || sig.extractedHost }}</strong>
                  </p>

                  <div class="vigil-confidence-row">
                    <span class="vigil-confidence-label">
                      Confiança: {{ Math.round((sig.confidence ?? 0) * 100) }}%
                    </span>
                    <div class="vigil-confidence-track" aria-hidden="true">
                      <div
                        class="vigil-confidence-fill"
                        :class="`is-${sig.classification}`"
                        :style="{ width: `${Math.round((sig.confidence ?? 0) * 100)}%` }"
                      />
                    </div>
                  </div>

                  <p v-if="sig.rationale" class="vigil-rationale">“{{ sig.rationale }}”</p>

                  <div class="vigil-actions" role="group" aria-label="Corrigir classificação">
                    <button
                      v-for="cat in categories"
                      :key="cat.value"
                      type="button"
                      class="vigil-fix-btn"
                      :class="{ 'is-current': sig.classification === cat.value }"
                      :disabled="savingId === sig._id"
                      @click="correctSignal(sig, cat.value)"
                    >
                      {{ cat.label }}
                    </button>
                  </div>
                </li>
              </ul>
            </template>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import DopamineSourcesTab from '~/features/monitoring/components/DopamineSourcesTab.vue';
import EmaSummaryTab from '~/features/monitoring/components/EmaSummaryTab.vue';
import FocusContractTab from '~/features/monitoring/components/FocusContractTab.vue';
import GuardianWeekTab from '~/features/monitoring/components/GuardianWeekTab.vue';
import IfThenRulesTab from '~/features/monitoring/components/IfThenRulesTab.vue';
import {
  useMonitoring,
  type ContextSignalView,
  type SignalClassification,
} from '~/composables/useMonitoring';

const {
  signals,
  drawerOpen,
  drawerTab: activeTab,
  closeDrawer,
  loadSignals,
  submitFeedback,
} = useMonitoring();

const createLocalRule = ref(true);
const savingId = ref<string | null>(null);

const categories: Array<{ value: SignalClassification; label: string }> = [
  { value: 'productive', label: 'Produtivo' },
  { value: 'neutral', label: 'Neutro' },
  { value: 'distracted', label: 'Distração' },
];

function labelOf(c: SignalClassification): string {
  if (c === 'productive') return 'Produtivo';
  if (c === 'distracted') return 'Distração';
  return 'Neutro';
}

function sourceLabel(src: ContextSignalView['classificationSource']): string {
  if (src === 'ai') return 'IA';
  if (src === 'user-corrected') return 'Corrigido por você';
  if (src === 'privacy-rule') return 'Regra local';
  if (src === 'guardian') return 'Guardião';
  return 'Heurística';
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

async function correctSignal(sig: ContextSignalView, target: SignalClassification) {
  savingId.value = sig._id;
  try {
    await submitFeedback(sig._id, {
      classification: target,
      createRule: createLocalRule.value,
      allowAi: createLocalRule.value ? false : undefined,
      rulePattern: sig.extractedHost || sig.appOrSite || undefined,
      matchType: sig.extractedHost ? 'domain' : sig.appOrSite ? 'app' : 'keyword',
    });
  } finally {
    savingId.value = null;
  }
}
</script>

<style scoped src="./VigilTowerDrawer.css" />
