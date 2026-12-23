<template>
  <!-- Quadro de riscos: primeiro o que pede atenção, depois o que decidir, vigiar e o arquivo -->
  <div class="risk-ledger">
    <div class="ledger-head">
      <p class="ledger-summary">
        {{ summary || 'Riscos de execução do seu projeto, com o que observar e o que fazer.' }}
      </p>
      <v-btn
        variant="flat"
        class="guild-btn guild-btn--wood assess-btn"
        prepend-icon="mdi-crystal-ball"
        :loading="assessing"
        @click="$emit('assess')"
      >
        {{ items.length ? 'Reavaliar riscos' : 'Avaliar riscos' }}
      </v-btn>
    </div>

    <p v-if="items.length" class="ledger-hint">
      Reavaliar troca só os riscos sugeridos em que você ainda não decidiu nada.
    </p>

    <section v-for="group in groups" :key="group.id" class="risk-group" :class="`group-${group.id}`">
      <button
        type="button"
        class="group-head"
        :aria-expanded="isOpen(group.id)"
        @click="toggle(group.id)"
      >
        <span class="group-title">{{ group.title }} ({{ group.items.length }})</span>
        <span class="group-hint">{{ group.hint }}</span>
        <span aria-hidden="true">{{ isOpen(group.id) ? '▾' : '▸' }}</span>
      </button>

      <ul v-if="isOpen(group.id)" class="ledger-list">
        <li
          v-for="{ risk, reading } in group.items"
          :key="risk._id"
          class="risk-card"
          :class="[`tone-${severityMeta(risk.severity).tone}`, { 'is-closed': group.id === 'closed' }]"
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

          <p v-if="responseMeta(risk.response)" class="risk-response">
            {{ responseMeta(risk.response)!.icon }} {{ responseMeta(risk.response)!.title }}
          </p>

          <p v-if="reading" class="risk-reading" :class="`state-${reading.state}`">
            {{ reading.detail }}
          </p>

          <p v-if="risk.trigger && group.id !== 'closed'" class="risk-line">
            <span class="risk-line-label">⚠️ Sinal:</span> {{ risk.trigger }}
          </p>
          <p v-if="risk.mitigationPlan && group.id !== 'closed'" class="risk-line">
            <span class="risk-line-label">🛠️ Ação:</span> {{ risk.mitigationPlan }}
          </p>

          <div class="risk-actions">
            <template v-if="group.id === 'triggered' && reading?.state === 'ask'">
              <v-btn
                variant="flat"
                size="small"
                class="guild-btn guild-btn--wood act-yes"
                @click="$emit('check', { riskId: risk._id, happened: true })"
              >
                Sim, aconteceu
              </v-btn>
              <v-btn
                variant="flat"
                size="small"
                class="guild-btn guild-btn--ink act-no"
                @click="$emit('check', { riskId: risk._id, happened: false })"
              >
                Não
              </v-btn>
            </template>

            <template v-else-if="group.id === 'triggered'">
              <v-btn
                v-if="risk.mitigationPlan && !risk.taskId"
                variant="flat"
                size="small"
                class="guild-btn guild-btn--gold act-now"
                @click="$emit('act-now', risk._id)"
              >
                Fazer a ação agora
              </v-btn>
              <span v-else-if="risk.taskId" class="risk-task-done">✔ Tarefa já criada</span>
              <v-btn
                variant="flat"
                size="small"
                class="guild-btn guild-btn--wood act-handled"
                @click="$emit('check', { riskId: risk._id, happened: false })"
              >
                Já tratei
              </v-btn>
            </template>

            <v-btn
              variant="flat"
              size="small"
              :class="[
                'guild-btn act-decide',
                group.id === 'decide' ? 'guild-btn--gold' : 'guild-btn--ink',
              ]"
              @click="$emit('decide', risk)"
            >
              {{ group.id === 'decide' ? 'Decidir o que fazer' : 'Mudar resposta' }}
            </v-btn>
            <v-btn
              v-if="group.id !== 'closed'"
              variant="text"
              size="small"
              class="act-resolve"
              @click="$emit('resolve', risk._id)"
            >
              Marcar resolvido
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
    </section>

    <p v-if="items.length === 0" class="ledger-empty">
      Nenhum risco registrado. Avalie os riscos para ver o que pode atrapalhar este projeto e decidir o
      que fazer com cada um.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import {
  BUCKETS,
  boardSummary,
  impactLabel,
  probabilityLabel,
  responseMeta,
  severityMeta,
  sortByWeight,
  type Risk,
  type RiskBoardItem,
  type RiskBucket,
} from '~/features/projects/composables/useRisks';

const props = defineProps<{
  items: RiskBoardItem[];
  assessing: boolean;
}>();

defineEmits<{
  assess: [];
  decide: [risk: Risk];
  'act-now': [riskId: string];
  check: [payload: { riskId: string; happened: boolean }];
  resolve: [riskId: string];
  'delete-risk': [riskId: string];
}>();

const summary = computed(() => boardSummary(props.items));
const groups = computed(() =>
  BUCKETS.map((b) => ({
    ...b,
    items: sortByWeight(props.items.filter((i) => i.bucket === b.id)),
  })).filter((g) => g.items.length > 0),
);

// o arquivo começa recolhido
const toggled = ref<Partial<Record<RiskBucket, boolean>>>({});
const isOpen = (id: RiskBucket) => toggled.value[id] ?? id !== 'closed';
const toggle = (id: RiskBucket) => {
  toggled.value = { ...toggled.value, [id]: !isOpen(id) };
};
</script>

<style scoped>
/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.risk-ledger :is(p, span, li, button) {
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
}

.group-head {
  display: flex;
  width: 100%;
  align-items: baseline;
  gap: 0.6rem;
  padding: 0.3rem 0;
  border: 0;
  border-bottom: 1px solid rgba(110, 70, 30, 0.3);
  background: none;
  font: inherit;
  color: #5a3416;
  cursor: pointer;
}

.group-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 1.02rem;
}

.group-hint {
  flex: 1;
  font-size: 0.78rem;
  color: #6b4f3a;
}

.group-triggered .group-title {
  color: var(--guild-wax-red, #a61b2b);
}

.ledger-list {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(320px, 100%), 1fr));
  gap: 0.6rem;
  margin: 0.5rem 0 0;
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
  opacity: 0.7;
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
}

.risk-odds {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem;
  font-size: 0.8rem;
  color: #6b4f3a;
}

.risk-response {
  margin: 0;
  font-size: 0.84rem;
  font-weight: 600;
  color: #5a3416;
}

.risk-reading {
  margin: 0;
  padding: 0.3rem 0.55rem;
  border-radius: 6px;
  font-size: 0.84rem;
  background: rgba(110, 70, 30, 0.08);
  color: #3d2814;
}

.risk-reading.state-triggered,
.risk-reading.state-ask {
  background: rgba(166, 27, 43, 0.1);
  color: #7a1a22;
}

.risk-line {
  margin: 0;
  font-size: 0.84rem;
  line-height: 1.35;
  color: #3d2814;
}

.risk-line-label {
  font-weight: 600;
}

.risk-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  margin-top: 0.15rem;
}

.risk-task-done {
  font-size: 0.82rem;
  color: var(--guild-wax-green, #1f8a4c);
}

.risk-delete {
  margin-left: auto;
}

.act-resolve {
  text-transform: none;
  letter-spacing: normal;
}
</style>
