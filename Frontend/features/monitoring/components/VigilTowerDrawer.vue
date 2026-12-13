<template>
  <Teleport to="body">
    <div
      v-if="drawerOpen"
      class="vigil-backdrop"
      role="presentation"
      @click.self="closeDrawer"
    >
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
            <p class="vigil-subtitle">Sinais sanitizados, confiança da IA e correções locais.</p>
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
          <button type="button" class="vigil-tab is-active">
            Sinais &amp; IA
          </button>
        </nav>

        <div class="vigil-body">
          <div class="vigil-toolbar">
            <label class="vigil-rule-toggle">
              <input v-model="createLocalRule" type="checkbox" />
              <span>Criar regra local ao corrigir (não gastar IA)</span>
            </label>
            <button type="button" class="vigil-refresh-btn" @click="loadSignals()">
              Atualizar
            </button>
          </div>

          <p v-if="!signals.length" class="vigil-empty">
            Nenhum sinal registrado ainda hoje. Use a pílula da Vigília para registrar seu contexto.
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

              <p v-if="sig.rationale" class="vigil-rationale">
                {{ sig.rationale }}
              </p>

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
        </div>
      </aside>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import {
  useMonitoring,
  type ContextSignalView,
  type SignalClassification,
} from '~/composables/useMonitoring';

const { signals, drawerOpen, closeDrawer, loadSignals, submitFeedback } = useMonitoring();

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
      rulePattern: sig.extractedHost || sig.appOrSite || undefined,
      matchType: sig.extractedHost ? 'domain' : sig.appOrSite ? 'app' : 'keyword',
    });
  } finally {
    savingId.value = null;
  }
}
</script>

<style scoped>
.vigil-backdrop {
  position: fixed;
  inset: 0;
  z-index: 60;
  background: rgba(10, 8, 6, 0.55);
  display: flex;
  justify-content: flex-end;
}

.vigil-drawer {
  width: min(440px, 100vw);
  height: 100%;
  background: #1a1510;
  color: #f4ead6;
  border-left: 1px solid rgba(220, 178, 102, 0.3);
  display: flex;
  flex-direction: column;
  box-shadow: -12px 0 32px rgba(0, 0, 0, 0.5);
}

.vigil-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  padding: 16px 18px 12px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.vigil-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
}

.vigil-subtitle {
  margin: 4px 0 0;
  font-size: 12px;
  opacity: 0.72;
}

.vigil-close-btn {
  background: transparent;
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: inherit;
  border-radius: 6px;
  width: 28px;
  height: 28px;
  cursor: pointer;
}

.vigil-tabs {
  display: flex;
  gap: 8px;
  padding: 8px 18px 0;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
}

.vigil-tab {
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  color: inherit;
  padding: 8px 4px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
  opacity: 0.7;
}

.vigil-tab.is-active {
  opacity: 1;
  border-bottom-color: #d9a441;
}

.vigil-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px 18px 24px;
}

.vigil-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
  font-size: 12px;
}

.vigil-rule-toggle {
  display: flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
}

.vigil-refresh-btn {
  background: rgba(255, 255, 255, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: inherit;
  border-radius: 6px;
  padding: 4px 10px;
  font-size: 12px;
  cursor: pointer;
}

.vigil-empty {
  font-size: 13px;
  opacity: 0.75;
  padding: 20px 0;
}

.vigil-signal-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.vigil-signal-card {
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.1);
  border-radius: 10px;
  padding: 12px;
}

.vigil-signal-top {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
}

.vigil-badge {
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 700;
}

.vigil-badge.is-productive { background: rgba(74, 165, 97, 0.25); color: #8ce2a0; }
.vigil-badge.is-neutral { background: rgba(180, 180, 195, 0.2); color: #d5d7e0; }
.vigil-badge.is-distracted { background: rgba(214, 79, 79, 0.25); color: #f49b9b; }

.vigil-source { opacity: 0.72; }
.vigil-time { margin-left: auto; opacity: 0.6; }

.vigil-signal-text {
  margin: 8px 0 4px;
  font-size: 13px;
  line-height: 1.4;
}

.vigil-signal-meta {
  margin: 0 0 8px;
  font-size: 11px;
  opacity: 0.78;
}

.vigil-confidence-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 6px 0;
}

.vigil-confidence-label { font-size: 11px; opacity: 0.8; min-width: 92px; }

.vigil-confidence-track {
  flex: 1;
  height: 5px;
  background: rgba(255, 255, 255, 0.1);
  border-radius: 999px;
  overflow: hidden;
}

.vigil-confidence-fill { height: 100%; border-radius: 999px; }
.vigil-confidence-fill.is-productive { background: #52b86a; }
.vigil-confidence-fill.is-neutral { background: #9aa0b0; }
.vigil-confidence-fill.is-distracted { background: #dc5f5f; }

.vigil-rationale {
  margin: 6px 0 10px;
  font-size: 12px;
  opacity: 0.85;
  font-style: italic;
}

.vigil-actions {
  display: flex;
  gap: 6px;
}

.vigil-fix-btn {
  flex: 1;
  background: rgba(255, 255, 255, 0.06);
  border: 1px solid rgba(255, 255, 255, 0.14);
  color: inherit;
  border-radius: 6px;
  padding: 5px 8px;
  font-size: 11px;
  cursor: pointer;
}

.vigil-fix-btn.is-current {
  border-color: #d9a441;
  background: rgba(217, 164, 65, 0.18);
  font-weight: 700;
}
</style>
