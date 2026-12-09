<template>
  <div class="sheet" :class="`is-${overcommit.state}`">
    <h2 class="title">Orçamento</h2>
    <p v-if="!budget" class="note">Sem dados do dia.</p>
    <dl v-else class="rows">
      <dt>Acordado</dt>
      <dd>{{ hours(budget.awakeMinutes) }}</dd>
      <dt>Rotina</dt>
      <dd>{{ hours(budget.routineMinutes) }}</dd>
      <dt>Livre</dt>
      <dd>{{ hours(budget.freeMinutes) }}</dd>
      <dt>Folga</dt>
      <dd>{{ hours(budget.reserveMinutes) }}</dd>
      <dt>Planejado</dt>
      <dd>{{ hours(planned) }}</dd>
    </dl>
    <p class="state" role="status">{{ STATE_TEXT[overcommit.state] }}</p>
    <p v-if="overcommit.state === 'over'" class="note">
      Passa {{ hours(overcommit.overflowMinutes) }} do tempo livre. Nada é bloqueado.
    </p>
  </div>
</template>

<script setup lang="ts">
import type { DayBudgetView } from '~/features/day/composables/useDay';
import type { OvercommitState } from '~/composables/utils/dayAllocation';

defineProps<{
  budget: DayBudgetView | null;
  planned: number;
  overcommit: { state: OvercommitState; ratio: number; overflowMinutes: number };
}>();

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
  font-size: max(9px, 0.62cqw);
  line-height: 1.25;
}
.title {
  margin: 0 0 0.3cqw;
  font-family: var(--font-guild-title, 'Cinzel', serif);
  font-size: max(10px, 0.78cqw);
  text-align: center;
}
.rows {
  display: grid;
  grid-template-columns: 1fr auto;
  gap: 0.05cqw 0.3cqw;
  margin: 0;
}
.rows dt {
  color: #6a4520;
}
.rows dd {
  margin: 0;
  text-align: right;
  font-weight: 700;
}
.state {
  margin: 0.25cqw 0 0;
  padding: 0.05cqw 0;
  border-radius: 0.25cqw;
  text-align: center;
  font-weight: 700;
  background: rgba(59, 122, 42, 0.25);
}
.is-tight .state {
  background: rgba(200, 140, 30, 0.35);
}
.is-over .state {
  background: rgba(192, 57, 43, 0.35);
}
.note {
  margin: 0.25cqw 0 0;
  font-size: max(8px, 0.55cqw);
  font-style: italic;
  color: #6a4520;
}
</style>
