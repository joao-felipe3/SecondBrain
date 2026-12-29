<template>
  <!-- Equilíbrio da Jornada: alertas que levam a uma ação e uma faixa por item ao longo das ondas -->
  <div class="balance">
    <ul v-if="balance.alerts.length" class="alert-list">
      <li
        v-for="(alert, i) in balance.alerts"
        :key="`${alert.kind}-${i}`"
        class="alert"
        :class="`tone-${alertMeta(alert.kind).tone}`"
      >
        <span class="alert-icon" aria-hidden="true"
          ><BookGlyph :text="alertMeta(alert.kind).icon"
        /></span>
        <span class="alert-text">{{ alert.message }}</span>
        <v-btn
          variant="flat"
          size="small"
          class="guild-btn guild-btn--wood alert-fix"
          :aria-label="`${alertAction(alert.kind)}: ${alert.message}`"
          @click="emit('fix', alert)"
        >
          {{ alertAction(alert.kind) }}
        </v-btn>
      </li>
    </ul>
    <p v-else class="balance-ok">
      ✅ A jornada está equilibrada: nenhum hábito começa tarde e nenhuma parte fica parada por muito
      tempo.
    </p>

    <section class="strips">
      <div class="strips-head">
        <span class="strips-title">Trabalho de cada item ao longo das ondas</span>
        <span class="strips-legend">
          <i class="cell level-1" />pouco <i class="cell level-3" />muito <i class="cell gap" />parado
          <i class="cell current" />onda atual
        </span>
      </div>

      <ul class="strip-list">
        <li
          v-for="row in rows"
          :key="row.id"
          class="strip-row"
          :class="{ 'is-flagged': flagged.has(row.id) }"
          :style="{ '--depth': row.depth }"
        >
          <span class="strip-label" :title="row.description">
            <span class="kind" :class="`kind-${row.kind}`">{{ kindLabel(row.kind) }}</span>
            <span class="strip-desc">{{ row.description }}</span>
          </span>
          <span class="strip-cells" :style="{ '--cols': balance.waveNumbers.length }">
            <span
              v-for="cell in row.cells"
              :key="cell.waveNumber"
              class="cell"
              :class="[
                `level-${cell.level}`,
                { gap: cell.inGap && cell.level === 0, current: cell.isCurrent },
              ]"
              :title="cellTitle(cell)"
            />
          </span>
          <span class="strip-meta">
            <strong>{{ hoursProgress(row.balance) }}</strong>
            <small>{{ waveSpan(row.balance) }}</small>
          </span>
        </li>
      </ul>

      <div v-if="balance.waveNumbers.length" class="strip-axis">
        <span>Onda {{ balance.waveNumbers[0] }}</span>
        <span v-if="balance.currentWave">atual: {{ balance.currentWave }}</span>
        <span>Onda {{ balance.waveNumbers[balance.waveNumbers.length - 1] }}</span>
      </div>
      <p v-else class="balance-ok">Planeje as ondas para ver como a jornada se distribui no tempo.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import BookGlyph from '~/features/projects/components/BookGlyph.vue';
import {
  alertAction,
  alertMeta,
  hoursProgress,
  maxWaveHours,
  stripCells,
  waveSpan,
  type BalanceAlert,
  type BalanceCell,
  type JourneyBalance,
} from '~/features/projects/composables/useJourneyBalance';

interface JourneyRequirement {
  id: string;
  description: string;
  kind?: string;
  hierarchyLevel?: number;
}

const props = defineProps<{
  balance: JourneyBalance;
  requirements: JourneyRequirement[];
}>();

const emit = defineEmits<{ fix: [alert: BalanceAlert] }>();

const KIND_LABEL: Record<string, string> = {
  objective: 'Objetivo',
  habit: 'Hábito',
  stage: 'Etapa',
  action: 'Ação',
};
const kindLabel = (kind?: string) => KIND_LABEL[kind || ''] ?? 'Item';

const flagged = computed(
  () => new Set(props.balance.alerts.map((a) => a.itemId).filter((id): id is string => !!id)),
);

const rows = computed(() => {
  const byId = new Map(props.balance.items.map((i) => [i.id, i]));
  const max = maxWaveHours(props.balance);
  return props.requirements
    .filter((r) => byId.has(r.id))
    .map((r) => {
      const balance = byId.get(r.id)!;
      return {
        id: r.id,
        description: r.description,
        kind: r.kind || 'action',
        depth: Math.max(0, Number(r.hierarchyLevel ?? 1) - 1),
        balance,
        cells: stripCells(balance, props.balance, max),
      };
    });
});

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1).replace('.', ','));
const cellTitle = (cell: BalanceCell) =>
  `Onda ${cell.waveNumber}${cell.isCurrent ? ' (atual)' : ''}: ${
    cell.hours > 0 ? `${fmt(cell.hours)}h planejadas` : 'sem trabalho'
  }`;
</script>

<style scoped>
.balance {
  display: flex;
  flex-direction: column;
  gap: 0.7rem;
}

/* o livro justifica o texto das páginas; aqui abriria buracos entre as palavras */
.balance :is(p, li, span, small, strong) {
  text-align: left !important;
}

.alert-list {
  display: flex;
  flex-direction: column;
  gap: 0.4rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.alert {
  display: flex;
  gap: 0.5rem;
  padding: 0.5rem 0.7rem;
  border-left: 5px solid;
  border-radius: 6px;
  font-size: 0.9rem;
  line-height: 1.35;
}

.alert.tone-warn {
  border-color: var(--guild-wax-gold, #c9952b);
  background: rgba(201, 149, 43, 0.13);
  color: #4a3010;
}

.alert.tone-info {
  border-color: #8a6a4a;
  background: rgba(138, 106, 74, 0.1);
  color: #4a3520;
}

.alert-icon {
  flex: none;
}

.alert {
  align-items: center;
  flex-wrap: wrap;
}

.alert-text {
  flex: 1 1 260px;
}

.alert-fix {
  flex: none;
}

.balance-ok {
  margin: 0;
  font-size: 0.9rem;
  color: #2f5a3a;
}

.strips {
  padding: 0.6rem 0.8rem;
  border: 1px solid rgba(110, 70, 30, 0.25);
  border-radius: 8px;
  background: rgba(255, 252, 244, 0.9);
}

.strips-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.3rem 1rem;
  margin-bottom: 0.45rem;
}

.strips-title {
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: 0.98rem;
  color: #5a3416;
}

.strips-legend {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.74rem;
  color: #6b4f3a;
}

.strips-legend .cell {
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-left: 0.4rem;
}

.strip-list {
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.strip-row {
  display: grid;
  grid-template-columns: minmax(0, 30%) minmax(0, 1fr) 92px;
  align-items: center;
  gap: 0.6rem;
  padding: 0.15rem 0.2rem;
  border-radius: 4px;
}

.strip-row.is-flagged {
  background: rgba(201, 149, 43, 0.12);
}

.strip-label {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  min-width: 0;
  padding-left: calc(var(--depth) * 0.6rem);
}

.kind {
  flex: none;
  padding: 0 0.35rem;
  border-radius: 999px;
  font-size: 0.66rem;
  font-weight: 700;
  color: #fff;
  background: #8a6a4a;
}

.kind-objective {
  background: #6b3fa0;
}

.kind-habit {
  background: var(--guild-wax-blue, #20579a);
}

.kind-stage {
  background: #2c7a7b;
}

.kind-action {
  background: #8a6a4a;
}

.strip-desc {
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 0.84rem;
  color: #2f1f10;
}

.strip-cells {
  display: grid;
  grid-template-columns: repeat(var(--cols), minmax(0, 1fr));
  gap: 1px;
  height: 16px;
}

.cell {
  border-radius: 1px;
  background: rgba(110, 70, 30, 0.07);
}

.cell.level-1 {
  background: #c9dbb0;
}

.cell.level-2 {
  background: #7fb069;
}

.cell.level-3 {
  background: #2f7a3e;
}

.cell.gap {
  background: repeating-linear-gradient(135deg, rgba(166, 27, 43, 0.28) 0 2px, transparent 2px 4px);
}

.cell.current {
  outline: 2px solid var(--guild-wax-blue, #20579a);
  outline-offset: -1px;
}

.strip-meta {
  display: flex;
  flex-direction: column;
  line-height: 1.15;
}

.strip-meta strong {
  font-size: 0.8rem;
  color: #3d2814;
}

.strip-meta small {
  font-size: 0.7rem;
  color: #6b4f3a;
}

.strip-axis {
  display: flex;
  justify-content: space-between;
  margin: 0.3rem 92px 0 calc(30% + 0.6rem);
  font-size: 0.7rem;
  color: #6b4f3a;
}
</style>
