<template>
  <!-- Alertas de qualquer missão (prazo, atraso, desvio de tempo): valem para o app todo, por isso ficam na ficha -->
  <section aria-labelledby="hero-alerts-title">
    <h3 id="hero-alerts-title" class="alerts-title">Alertas</h3>
    <p v-if="alerts.length === 0" class="alerts-empty">Nenhum alerta por enquanto.</p>
    <WhyLink v-if="alerts.length" id="risk-alerts" text="Por que estes alertas?" />
    <ul v-if="alerts.length" class="alerts-list">
      <li v-for="alert in alerts" :key="alert._id">
        <button
          type="button"
          class="alerts-item"
          :class="{ 'is-read': alert.isRead }"
          :title="alert.task ? 'Abrir a missão' : 'Marcar como lido'"
          @click="onAlertClick(alert)"
        >
          <span v-if="!alert.isRead" class="alert-unread" role="img" aria-label="Não lido"></span>
          <span :class="['alert-type', `alert-${alert.type}`]">{{ alert.type }}</span>
          <span class="alert-message">{{ alert.message }}</span>
          <span v-if="alert.recommendation" class="alert-reco">{{ alert.recommendation }}</span>
          <span class="alert-time">{{ formatDate(alert.createdAt) }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import WhyLink from '~/components/shared/WhyLink.vue';
import { useAlertsStore } from '~/stores/alerts';
import type { AlertItem } from '~/models/Alert';

/** `navigate`: a missão vai abrir no mural; a ficha se fecha. */
const emit = defineEmits<{ navigate: [] }>();

const router = useRouter();
const alertsStore = useAlertsStore();
const alerts = computed(() => alertsStore.activeAlerts);

/** O clique marca como lido e leva à missão do alerta (sem missão, só marca). */
function onAlertClick(alert: AlertItem) {
  if (!alert.isRead) void alertsStore.markRead(alert._id);
  if (!alert.task) return;
  emit('navigate');
  void router.push({ path: '/tasks', query: { taskId: String(alert.task) } });
}

function formatDate(value: unknown) {
  if (!value) return '';
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString();
}

onMounted(() => {
  void alertsStore.loadAlerts();
});
</script>

<style scoped>
.alerts-title {
  margin: 0 0 0.6rem;
  padding-bottom: 0.3rem;
  border-bottom: 1px solid rgba(92, 58, 30, 0.35);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1rem;
}

.alerts-empty {
  margin: 0;
  font-size: 0.85rem;
  color: var(--ink-soft);
}

.alerts-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.alerts-item {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  width: 100%;
  padding: 0.55rem 1.6rem 0.55rem 0.7rem;
  margin-bottom: 0.5rem;
  border: 1px solid rgba(92, 58, 30, 0.45);
  border-radius: 6px;
  background: rgba(255, 247, 222, 0.62);
  color: var(--ink);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.alerts-item:hover {
  border-color: #8e1408;
  background: #fff6da;
}

.alerts-item:focus-visible {
  outline: 2px solid var(--guild-wax-gold, hsl(42, 85%, 45%));
  outline-offset: 1px;
}

.alerts-item.is-read {
  border-color: rgba(92, 58, 30, 0.2);
  background: transparent;
}

.alerts-item.is-read > span {
  opacity: 0.7;
}

.alert-unread {
  position: absolute;
  top: 0.7rem;
  right: 0.7rem;
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  background: #8e1408;
}

.alert-type {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.alert-message {
  font-size: 0.9rem;
}

.alert-reco {
  font-size: 0.82rem;
  font-style: italic;
}

.alert-time {
  font-size: 0.75rem;
  color: var(--ink-soft);
}

.alert-warning {
  color: #8a5000;
}

.alert-error {
  color: #a52828;
}

.alert-info {
  color: #2b5db3;
}
</style>
