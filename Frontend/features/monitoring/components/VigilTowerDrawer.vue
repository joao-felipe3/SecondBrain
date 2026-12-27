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
              <p class="vigil-subtitle">Como você quer se proteger das distrações.</p>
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
              v-for="tab in TABS"
              :key="tab.value"
              type="button"
              class="vigil-tab"
              :class="{ 'is-active': activeTab === tab.value }"
              :aria-pressed="activeTab === tab.value"
              @click="activeTab = tab.value"
            >
              {{ tab.label }}
            </button>
          </nav>

          <div class="vigil-body">
            <IfThenRulesTab v-if="activeTab === 'ifthen'" />
            <FocusContractTab v-else-if="activeTab === 'contract'" />
            <template v-else>
              <button
                v-if="isEnabled && !isPaused"
                type="button"
                class="vigil-log-btn"
                @click="logContextNow"
              >
                Registrar contexto agora
              </button>
              <DopamineSourcesTab />
              <GuardianSignals />
              <p class="vigil-elsewhere">
                <NuxtLink to="/evolution?tab=focus" @click="closeDrawer"
                  >Ver a semana do Guardião na Evolução</NuxtLink
                >
              </p>
            </template>
          </div>
        </aside>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import DopamineSourcesTab from '~/features/monitoring/components/DopamineSourcesTab.vue';
import FocusContractTab from '~/features/monitoring/components/FocusContractTab.vue';
import GuardianSignals from '~/features/monitoring/components/GuardianSignals.vue';
import IfThenRulesTab from '~/features/monitoring/components/IfThenRulesTab.vue';
import { useMonitoring, type MonitoringDrawerTab } from '~/composables/useMonitoring';

const { drawerOpen, drawerTab: activeTab, isEnabled, isPaused, askNow, closeDrawer } = useMonitoring();

function logContextNow() {
  closeDrawer();
  askNow();
}

/** Só o que protege o foco. Como a semana foi e os check-ins ficam na Evolução (ADR-038). */
const TABS: Array<{ value: MonitoringDrawerTab; label: string }> = [
  { value: 'guardian', label: 'Guardião' },
  { value: 'ifthen', label: 'Regras Se-Então' },
  { value: 'contract', label: 'Contrato' },
];
</script>

<style scoped src="./VigilTowerDrawer.css" />
