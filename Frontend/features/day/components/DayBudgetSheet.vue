<template>
  <div class="sheet" :class="`is-${overcommit.state}`">
    <h2 class="title">Orçamento</h2>
    <p v-if="!budget" class="note">Sem dados do dia.</p>
    <dl v-else class="rows">
      <!-- a placa pintada não tem altura para mais uma linha: a nota do modo do dia ocupa o lugar desta -->
      <div v-if="!modeNote" class="row">
        <dt>Acordado</dt>
        <dd>{{ hours(budget.awakeMinutes) }}</dd>
      </div>
      <div class="row">
        <dt>Rotina</dt>
        <dd>{{ hours(budget.routineMinutes) }}</dd>
      </div>
      <div class="row">
        <dt>Livre</dt>
        <dd>{{ hours(budget.freeMinutes) }}</dd>
      </div>
      <div class="row">
        <dt>Folga</dt>
        <dd>{{ hours(budget.reserveMinutes) }}</dd>
      </div>
      <div class="row is-planned">
        <dt>Planejado</dt>
        <dd>{{ hours(planned) }}</dd>
      </div>
    </dl>
    <p class="state" role="status">{{ STATE_TEXT[overcommit.state] }}</p>
    <p v-if="modeNote" class="note" :title="capacityNote(dayFactor ?? 1)">{{ modeNote }}</p>
    <p v-if="overcommit.state === 'over'" class="note">
      Passa {{ hours(overcommit.overflowMinutes) }} do tempo livre. Nada é bloqueado.
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { capacityNote } from '~/composables/utils/dayEnergy';
import type { DayBudgetView } from '~/features/day/composables/useDay';
import type { OvercommitState } from '~/composables/utils/dayAllocation';

const props = defineProps<{
  budget: DayBudgetView | null;
  planned: number;
  overcommit: { state: OvercommitState; ratio: number; overflowMinutes: number };
  /** Quanto da capacidade vale hoje (modo do dia). */
  dayFactor?: number;
}>();

const modeNote = computed(() => capacityNote(props.dayFactor ?? 1, true));

const STATE_TEXT: Record<OvercommitState, string> = {
  comfortable: 'Folgado',
  tight: 'Apertado',
  over: 'Estourou',
};

/** 150 -> "2h30"; 45 -> "45min". */
function hours(minutes: number): string {
  const m = Math.round(minutes);
  if (m < 60) return `${m}min`;
  return `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}`;
}
</script>

<style scoped>
.sheet {
  display: flex;
  flex-direction: column;
  justify-content: center;
  height: 100%;
  font-size: max(10px, 0.64cqw);
  line-height: 1.2;
}
.title {
  margin: 0 0 0.45cqw;
  padding-bottom: 0.3cqw;
  border-bottom: 1px solid rgba(106, 69, 32, 0.45);
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(12px, 0.88cqw);
  letter-spacing: 0.04em;
  text-align: center;
}
.rows {
  display: flex;
  flex-direction: column;
  gap: 0.28cqw;
  margin: 0;
}
/* cada linha: rótulo, pontilhado e valor, como num livro-caixa */
.row {
  display: flex;
  align-items: baseline;
  gap: 0.3cqw;
}
.row::before {
  content: '';
  order: 1;
  flex: 1;
  min-width: 0.3cqw;
  align-self: flex-end;
  margin-bottom: 0.22em;
  border-bottom: 1px dotted rgba(106, 69, 32, 0.5);
}
.row dt {
  order: 0;
  flex-shrink: 0;
  color: #6a4520;
}
.row dd {
  order: 2;
  flex-shrink: 0;
  margin: 0;
  white-space: nowrap;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}
.row.is-planned {
  margin-top: 0.2cqw;
  padding-top: 0.28cqw;
  border-top: 1px solid rgba(106, 69, 32, 0.45);
}
.row.is-planned dt {
  color: #3d1f08;
  font-weight: 700;
}
.state {
  margin: 0.45cqw 0 0;
  padding: 0.12cqw 0;
  border-radius: 999px;
  text-align: center;
  font-weight: 700;
  letter-spacing: 0.03em;
  background: rgba(59, 122, 42, 0.28);
}
.is-tight .state {
  background: rgba(200, 140, 30, 0.38);
}
.is-over .state {
  background: rgba(192, 57, 43, 0.38);
}
.note {
  margin: 0.3cqw 0 0;
  font-size: max(9px, 0.6cqw);
  font-style: italic;
  text-align: center;
  color: #6a4520;
}
</style>
