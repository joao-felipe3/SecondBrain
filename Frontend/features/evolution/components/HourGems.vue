<!-- Dias da semana por faixas do dia: quanto maior a gema, mais tempo. Quem não usa o mouse tem a tabela embaixo. -->
<template>
  <div>
    <div class="gems" :class="{ 'is-amber': amber }" aria-hidden="true">
      <span />
      <span v-for="day in WEEK_DAYS" :key="day">{{ day }}</span>
      <template v-for="row in rows" :key="row.label">
        <span class="slot">{{ row.label }}</span>
        <div
          v-for="(minutes, i) in row.minutes"
          :key="i"
          class="cell"
          v-on="tipOn(`${WEEK_DAYS[i]}, ${row.label}\n${clock(minutes)} por semana, em média`)"
        >
          <i :class="{ 'is-none': !minutes }" :style="{ width: size(minutes) }" />
        </div>
      </template>
    </div>
    <p class="hint"><slot /></p>
    <NumbersTable
      :head="['Horário', ...WEEK_DAYS]"
      :rows="table"
      note="Em minutos por semana, em média."
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import NumbersTable from '~/features/evolution/components/NumbersTable.vue';
import { useChartTip } from '~/features/evolution/composables/useChartTip';
import { clock } from '~/features/evolution/utils/evolution';
import { WEEK_DAYS, type HoursRow } from '~/features/evolution/utils/focus';

const props = defineProps<{ rows: HoursRow[]; amber?: boolean }>();
const { tipOn } = useChartTip();

const longest = computed(() => Math.max(1, ...props.rows.flatMap((row) => row.minutes)));
/** A área acompanha o tempo; o que é pouco ainda se vê. */
const size = (minutes: number) =>
  `${minutes ? Math.max(8, 36 * Math.sqrt(minutes / longest.value)) : 4}px`;
const table = computed(() => props.rows.map(({ label, minutes }) => [label, ...minutes.map(String)]));
</script>

<style scoped>
.gems {
  display: grid;
  grid-template-columns: 54px repeat(7, minmax(0, 1fr));
  gap: 2px;
  align-items: center;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.82rem;
  text-align: center;
}

.slot {
  text-align: left;
}

.cell {
  display: grid;
  height: 38px;
  place-items: center;
}

.cell i {
  aspect-ratio: 1;
  background: conic-gradient(
    #12a594 0 60deg,
    #0d8073 0 120deg,
    #0a6358 0 180deg,
    #0d8073 0 240deg,
    #3cc4b4 0 300deg,
    #a5f0e6 0
  );
  clip-path: polygon(50% 0, 95% 25%, 95% 75%, 50% 100%, 5% 75%, 5% 25%);
}

.is-amber .cell i {
  background: conic-gradient(
    #c98a1e 0 60deg,
    #9d6911 0 120deg,
    #7b510b 0 180deg,
    #9d6911 0 240deg,
    #e2ab45 0 300deg,
    #fbe0a4 0
  );
}

.gems .cell i.is-none {
  border-radius: 50%;
  background: var(--evo-empty, #5a4f56);
  clip-path: none;
}

.hint {
  margin-top: 14px;
  color: var(--evo-muted, #c9bfb6);
  font-size: 0.875rem;
}

html.is-phone .gems {
  grid-template-columns: 48px repeat(7, minmax(0, 1fr));
}
</style>
