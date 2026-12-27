<template>
  <!-- Alertas de qualquer missão (prazo, atraso, desvio de tempo): valem para o app todo, por isso ficam na ficha -->
  <section aria-labelledby="hero-alerts-title">
    <div class="section-head">
      <h3 id="hero-alerts-title" class="section-title">Alertas</h3>
      <WhyLink v-if="alerts.length" id="risk-alerts" text="Por que estes alertas?" />
    </div>
    <p v-if="alerts.length === 0" class="note">Nenhum alerta por enquanto.</p>
    <ul v-else class="alerts-list">
      <li v-for="alert in alerts" :key="alert._id">
        <button
          type="button"
          class="alerts-item"
          :class="{ 'is-read': alert.isRead }"
          :title="alert.task ? 'Abrir a missão' : 'Marcar como lido'"
          @click="onAlertClick(alert)"
        >
          <span class="alert-type" :class="`alert-${alert.type}`">
            <span v-if="!alert.isRead" class="alert-unread" role="img" aria-label="Não lido"></span>
            {{ TYPE_LABEL[alert.type] ?? alert.type }}
          </span>
          <span class="alert-text">
            <span class="alert-message">{{ alert.message }}</span>
            <span v-if="alert.recommendation" class="alert-reco">{{ alert.recommendation }}</span>
          </span>
          <span class="alert-time">{{ when(alert.createdAt) }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import WhyLink from '~/components/shared/WhyLink.vue';
import { whenText } from '~/composables/utils/taskReminder';
import { useAlertsStore } from '~/stores/alerts';
import type { AlertItem } from '~/models/Alert';

/** `navigate`: a missão vai abrir no mural; a ficha se fecha. */
const emit = defineEmits<{ navigate: [] }>();

const TYPE_LABEL: Record<AlertItem['type'], string> = {
  error: 'Urgente',
  warning: 'Atenção',
  info: 'Aviso',
};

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

const when = (at: AlertItem['createdAt']) =>
  at && !Number.isNaN(new Date(at).getTime()) ? whenText(at) : '';

onMounted(() => {
  void alertsStore.loadAlerts();
});
</script>

<style scoped src="~/assets/css/sheet-parts.css"></style>
<style scoped>
.alerts-list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.alerts-list li {
  break-inside: avoid;
}

.alerts-list li + li {
  border-top: 1px solid rgba(92, 58, 30, 0.18);
}

.alerts-item {
  display: grid;
  grid-template-columns: 5.6rem minmax(0, 1fr) auto;
  gap: 0 0.75rem;
  align-items: baseline;
  width: 100%;
  padding: 0.5rem 0.4rem;
  font: inherit;
  line-height: 1.35;
  text-align: left;
  color: var(--ink);
  background: none;
  border: 0;
  border-radius: 6px;
  cursor: pointer;
}

.alerts-item:hover {
  background: rgba(255, 249, 232, 0.9);
}

.alerts-item:focus-visible {
  outline: 2px solid hsl(38, 80%, 32%);
  outline-offset: -1px;
}

.alert-type {
  position: relative;
  padding-left: 0.95rem;
  font-size: 0.82rem;
  font-weight: 600;
}

.alert-unread {
  position: absolute;
  top: 0.35rem;
  left: 0;
  width: 0.5rem;
  height: 0.5rem;
  background: #8e1408;
  border-radius: 50%;
}

.alert-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.alert-message {
  font-size: 0.9rem;
  font-weight: 500;
}

.alert-reco,
.alert-time {
  font-size: 0.8rem;
  color: var(--ink-soft);
}

.alert-time {
  white-space: nowrap;
}

.is-read .alert-message {
  font-weight: 400;
  color: var(--ink-soft);
}

.alert-warning {
  color: hsl(30, 90%, 25%);
}

.alert-error {
  color: hsl(4, 70%, 32%);
}

.alert-info {
  color: hsl(215, 50%, 32%);
}

html.is-phone .alerts-item {
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 2px 12px;
  padding: 10px 4px;
}

html.is-phone .alert-text {
  grid-row: 2;
  grid-column: 1 / -1;
}

html.is-phone .alert-reco,
html.is-phone .alert-time,
html.is-phone .alert-type {
  font-size: 0.85rem;
}
</style>
