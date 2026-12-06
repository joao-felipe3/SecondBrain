<template>
  <v-menu :close-on-content-click="false" location="bottom end">
    <template #activator="{ props: activatorProps }">
      <slot name="activator" :props="activatorProps" :unread-count="unreadCount" />
    </template>

    <div class="alerts-paper" role="dialog" aria-label="Alertas">
      <h3 class="alerts-title">Alertas</h3>
      <div class="alerts-rule" aria-hidden="true"><span>❦</span></div>

      <p v-if="alerts.length === 0" class="alerts-empty">Nenhum alerta por enquanto.</p>
      <ul v-else class="alerts-list">
        <li v-for="alert in alerts" :key="alert._id">
          <button type="button" class="alerts-item" @click="alertsStore.markRead(alert._id)">
            <span :class="['alert-type', `alert-${alert.type}`]">{{ alert.type }}</span>
            <span class="alert-message">{{ alert.message }}</span>
            <span v-if="alert.recommendation" class="alert-reco">{{ alert.recommendation }}</span>
            <span class="alert-time">{{ formatDate(alert.createdAt) }}</span>
          </button>
        </li>
      </ul>
    </div>
  </v-menu>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useAlertsStore } from '~/stores/alerts';

const alertsStore = useAlertsStore();
const alerts = computed(() => alertsStore.alerts);
const unreadCount = computed(() => alertsStore.unreadCount);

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
.alerts-paper {
  width: min(460px, 92vw);
  max-height: 420px;
  overflow-y: auto;
  padding: 1rem 1.2rem 1.2rem;
  border: 2px solid rgba(36, 16, 2, 0.5);
  border-radius: 7px 11px 8px 10px;
  background: linear-gradient(180deg, #f6e8c3, #e6cf9a);
  box-shadow: 0 10px 24px rgba(0, 0, 0, 0.55);
  font-family: 'IM Fell English', Georgia, serif;
  color: #241002;
}

.alerts-title {
  margin: 0;
  text-align: center;
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 1.6rem;
  font-weight: 400;
}

.alerts-rule {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  margin-bottom: 0.6rem;
  color: #3f220a;
}

.alerts-rule::before,
.alerts-rule::after {
  content: '';
  flex: 1;
  height: 2px;
  background: linear-gradient(90deg, transparent, #3f220a);
}

.alerts-rule::after {
  transform: scaleX(-1);
}

.alerts-empty {
  margin: 0.5rem 0;
  text-align: center;
  font-size: 1.2rem;
  font-style: italic;
  color: #3f220a;
}

.alerts-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.alerts-item {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  width: 100%;
  padding: 0.55rem 0.7rem;
  margin-bottom: 0.5rem;
  border: 2px solid rgba(36, 16, 2, 0.35);
  border-radius: 7px 11px 8px 10px;
  background: rgba(255, 247, 222, 0.62);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.alerts-item:hover {
  border-color: #8e1408;
  background: #fff6da;
}

.alert-type {
  font-family: 'IM Fell English SC', 'IM Fell English', Georgia, serif;
  font-size: 0.95rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.alert-message {
  font-size: 1.2rem;
}

.alert-reco {
  font-size: 1.05rem;
  font-style: italic;
  color: #3f220a;
}

.alert-time {
  font-size: 0.95rem;
  opacity: 0.75;
}

.alert-warning {
  color: #9a5a00;
}

.alert-error {
  color: #a52828;
}

.alert-info {
  color: #2b5db3;
}
</style>
