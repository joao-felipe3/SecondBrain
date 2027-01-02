<!-- As semanas de um bloco em colunas: a altura é o volume, e a cor é o peso da semana. Tocar escolhe qual ajustar. -->
<template>
  <div class="weeks-box">
    <div ref="strip" class="weeks" role="group" aria-label="Semanas do bloco">
      <button
        v-for="week in block.weeks"
        :key="week.weekNumber"
        type="button"
        :aria-pressed="week.weekNumber === chosen?.weekNumber"
        :aria-label="`Semana ${week.weekNumber}, ${formatShortDate(week.weekStart)}, ${week.volumePercent}%`"
        @click="picked = week.weekNumber"
      >
        <i :class="`is-${week.intensity}`" :style="{ '--v': week.volumePercent }"
          >{{ week.volumePercent }}%</i
        >
        <b>{{ isNow(week) ? 'agora' : `sem. ${week.weekNumber}` }}</b>
        {{ formatShortDate(week.weekStart) }}
      </button>
    </div>
    <template v-if="chosen">
      <PhoneAcademySeg
        :model-value="chosen.intensity"
        :options="WEIGHTS"
        label="Peso da semana"
        :disabled="busy"
        @update:model-value="(id) => $emit('change', chosen!.weekNumber, WEEK_PRESETS[id])"
      />
      <p class="lf-small">
        Semana {{ chosen.weekNumber }}: {{ chosen.volumePercent }}% das séries,
        {{ plural(chosen.targetSessions, 'treino', 'treinos') }}, esforço
        {{ chosen.targetRpe.toLocaleString('pt-BR') }} de 10.
      </p>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import PhoneAcademySeg from '~/features/academy/components/PhoneAcademySeg.vue';
import { formatShortDate, shiftDateKey } from '~/features/home/kitchen.types';
import { plural, WEEK_PRESETS } from '../phoneTrainingPages';
import type { MesocycleItem, MesocycleWeekPlan } from '../training.types';

const props = defineProps<{ block: MesocycleItem; today: string; busy: boolean }>();
defineEmits<{ change: [weekNumber: number, plan: Partial<MesocycleWeekPlan>] }>();

const WEIGHTS = [
  { id: 'light', label: 'Leve' },
  { id: 'medium', label: 'Média' },
  { id: 'heavy', label: 'Pesada' },
] as const;

const isNow = (week: MesocycleWeekPlan) =>
  week.weekStart <= props.today && props.today < shiftDateKey(week.weekStart, 7);
const picked = ref<number | null>(null);
const chosen = computed(
  () =>
    props.block.weeks.find((w) => w.weekNumber === picked.value) ??
    props.block.weeks.find(isNow) ??
    props.block.weeks[0],
);

const strip = ref<HTMLElement | null>(null);
onMounted(() => {
  // num bloco comprido, a semana de agora já aparece
  const now = strip.value?.querySelector<HTMLElement>("[aria-pressed='true']");
  if (strip.value && now) strip.value.scrollLeft = now.offsetLeft - 90;
});
</script>

<style scoped>
.weeks-box {
  display: grid;
  gap: 9px;
  min-width: 0;
}

.weeks {
  position: relative;
  display: grid;
  grid-auto-columns: minmax(54px, 1fr);
  grid-auto-flow: column;
  gap: 8px;
  align-items: end;
  margin: 0 -6px;
  padding: 10px 6px 0;
  overflow-x: auto;
  scrollbar-width: none;
}

.weeks button {
  display: grid;
  justify-items: center;
  color: #6d4c2c;
  font: 400 0.71rem/1.25 var(--font-guild-body);
  text-align: center;
}

.weeks i {
  display: grid;
  place-items: center;
  width: 100%;
  height: calc(var(--v) * var(--tall, 0.72px));
  margin-bottom: 7px;
  border-radius: 5px 5px 2px 2px;
  box-shadow: inset 0 0 0 1.5px #0002;
  color: #fff6dc;
  font: normal 600 0.78rem var(--font-guild-body);
}

.is-light {
  background: linear-gradient(#3f7a49, #4c8556);
}

.is-medium {
  background: linear-gradient(#94631c, #a06f27);
}

.is-heavy {
  background: linear-gradient(#a33322, #ad4636);
}

.weeks [aria-pressed='true'] i {
  outline: 2.5px solid #e5b65c;
  outline-offset: 1.5px;
  box-shadow: 0 0 0 5.5px #7a3a10;
}

.weeks [aria-pressed='true'] b {
  color: #8a2413;
}

@media (max-height: 780px) {
  .weeks {
    --tall: 0.5px;
  }
}
</style>
