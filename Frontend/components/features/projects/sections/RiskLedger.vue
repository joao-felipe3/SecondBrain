<template>
  <!-- Registro de riscos: cada risco com o sinal de alerta e uma ação pequena que vira tarefa -->
  <div class="risk-ledger">
    <div class="ledger-head">
      <p class="ledger-summary">
        {{ summary || 'Riscos de execução do seu projeto, com o que observar e o que fazer.' }}
      </p>
      <v-btn
        variant="flat"
        class="guild-btn guild-btn--wood"
        prepend-icon="mdi-crystal-ball"
        :loading="assessing"
        @click="$emit('assess')"
      >
        {{ risks.length ? 'Reavaliar riscos' : 'Avaliar riscos' }}
      </v-btn>
    </div>

    <p v-if="risks.length" class="ledger-hint">
      Reavaliar troca os riscos sugeridos que você ainda não tratou. Os que você está mitigando, resolveu
      ou aceitou ficam.
    </p>

    <ul v-if="sorted.length" class="ledger-list">
      <li
        v-for="risk in sorted"
        :key="risk._id"
        class="risk-card"
        :class="[`tone-${severityMeta(risk.severity).tone}`, { 'is-closed': isClosed(risk) }]"
      >
        <div class="risk-top">
          <span class="risk-severity">{{ severityMeta(risk.severity).label }}</span>
          <p class="risk-description">{{ risk.description }}</p>
        </div>

        <div class="risk-odds">
          <span>{{ probabilityLabel(risk.probability) }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ impactLabel(risk.impact) }}</span>
        </div>

        <p v-if="risk.trigger" class="risk-line">
          <span class="risk-line-label">⚠️ Sinal de alerta:</span> {{ risk.trigger }}
        </p>
        <p v-if="risk.mitigationPlan" class="risk-line">
          <span class="risk-line-label">🛠️ Ação:</span> {{ risk.mitigationPlan }}
        </p>

        <div class="risk-actions">
          <v-select
            :model-value="risk.status"
            :items="RISK_STATUSES"
            item-title="title"
            item-value="value"
            density="compact"
            variant="outlined"
            hide-details
            class="risk-status"
            aria-label="Situação do risco"
            @update:model-value="(status) => $emit('update-status', { riskId: risk._id, status })"
          />
          <span v-if="risk.taskId" class="risk-task-done">
            <v-icon size="16">mdi-check-circle</v-icon> Virou tarefa
          </span>
          <v-btn
            v-else-if="risk.mitigationPlan"
            variant="flat"
            size="small"
            class="guild-btn guild-btn--gold"
            prepend-icon="mdi-sword"
            :loading="creatingTaskFor === risk._id"
            @click="$emit('create-task', risk._id)"
          >
            Virar tarefa
          </v-btn>
          <v-btn
            icon="mdi-delete-outline"
            size="small"
            variant="text"
            class="risk-delete"
            :aria-label="`Excluir risco: ${risk.description}`"
            @click="$emit('delete-risk', risk._id)"
          />
        </div>
      </li>
    </ul>

    <p v-else class="ledger-empty">
      Nenhum risco registrado. Avalie os riscos para ver o que pode atrapalhar este projeto e uma ação
      pequena para cada um.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import {
  RISK_STATUSES,
  impactLabel,
  probabilityLabel,
  riskSummary,
  severityMeta,
  sortRisks,
  type Risk,
} from '~/composables/features/useRisks';

const props = defineProps<{
  risks: Risk[];
  assessing: boolean;
  creatingTaskFor?: string | null;
}>();

defineEmits<{
  assess: [];
  'update-status': [payload: { riskId: string; status: string }];
  'create-task': [riskId: string];
  'delete-risk': [riskId: string];
}>();

const sorted = computed(() => sortRisks(props.risks));
const summary = computed(() => riskSummary(props.risks));
const isClosed = (risk: Risk) => risk.status === 'resolvido' || risk.status === 'aceito';
</script>

<style scoped>
/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.risk-ledger :is(p, span, li) {
  text-align: left !important;
}

.risk-ledger {
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
  text-align: left;
}

.ledger-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1rem;
}

.ledger-summary {
  margin: 0;
  font-size: 0.95rem;
  color: #4a3520;
}

.ledger-hint,
.ledger-empty {
  margin: 0;
  font-size: 0.82rem;
  color: #6b4f3a;
  text-align: left;
}

.ledger-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 0.6rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.risk-card {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  padding: 0.65rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-left: 6px solid #9a8a78;
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.92);
}

.risk-card.tone-high {
  border-left-color: var(--guild-wax-red, #a61b2b);
}

.risk-card.tone-medium {
  border-left-color: var(--guild-wax-gold, #c9952b);
}

.risk-card.tone-low {
  border-left-color: var(--guild-wax-green, #1f8a4c);
}

.risk-card.is-closed {
  opacity: 0.65;
}

.risk-top {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
}

.risk-severity {
  flex: none;
  padding: 0.05rem 0.45rem;
  border-radius: 999px;
  font-size: 0.72rem;
  font-weight: 700;
  color: #fff;
  background: #9a8a78;
}

.tone-high .risk-severity {
  background: var(--guild-wax-red, #a61b2b);
}

.tone-medium .risk-severity {
  background: var(--guild-wax-gold, #c9952b);
}

.tone-low .risk-severity {
  background: var(--guild-wax-green, #1f8a4c);
}

.risk-description {
  margin: 0;
  font-size: 0.95rem;
  font-weight: 600;
  line-height: 1.3;
  color: #2f1f10;
  text-align: left;
}

.risk-odds {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.risk-line {
  margin: 0;
  font-size: 0.86rem;
  line-height: 1.35;
  color: #3d2814;
  text-align: left;
}

.risk-line-label {
  font-weight: 600;
}

.risk-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-top: 0.15rem;
}

.risk-status {
  flex: 0 0 160px;
}

.risk-task-done {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.82rem;
  color: var(--guild-wax-green, #1f8a4c);
}

.risk-delete {
  margin-left: auto;
}
</style>
