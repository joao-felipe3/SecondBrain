<!--
  A prateleira do dia: um prato por refeição, na ordem do relógio. O da vez fica maior e com vapor, o que já foi comido
  ganha um visto e o que falta escolher é só o lugar marcado. Tocar num prato abre a folha da refeição.
-->
<template>
  <div class="shelf" role="group" aria-label="Refeições de hoje">
    <button
      v-for="slot in slots"
      :key="slot.id"
      type="button"
      class="shelf-meal"
      :class="{ 'is-now': slot.id === current }"
      :aria-label="`${slot.label} às ${hourText(slot.plannedMinute)}: ${spoken(slot)}`"
      @click="$emit('pick', slot.id)"
    >
      <PhoneMealPlate :tone="plateTone(slot)" :food="plateFood(slot)" :now="slot.id === current" />
      <span>
        {{ shortLabel(slot.label) }} <i>{{ hourText(slot.plannedMinute) }}</i>
      </span>
    </button>
  </div>
</template>

<script setup lang="ts">
import { hourText } from '~/features/training/phoneTraining';
import type { MealPlanSlot } from '../kitchen.types';
import { mealOf, plateFood, plateTone, shortLabel } from '../phoneKitchen';
import PhoneMealPlate from './PhoneMealPlate.vue';

defineProps<{ slots: MealPlanSlot[]; current: string | null }>();
defineEmits<{ pick: [id: string] }>();

function spoken(slot: MealPlanSlot): string {
  const tone = plateTone(slot);
  if (tone === 'empty') return 'escolher o prato';
  if (tone === 'skipped') return 'plano trocado';
  return tone === 'done' ? `${mealOf(slot) || 'refeição'}, já comi` : mealOf(slot);
}
</script>

<style scoped>
.shelf {
  --plate: 56px;
  display: grid;
  grid-auto-columns: minmax(74px, 1fr);
  grid-auto-flow: column;
  height: var(--rack);
  padding: 0 max(6px, calc(50% - 350px));
  overflow: auto hidden;
  scrollbar-width: none;
  background:
    linear-gradient(#0009, transparent 32%, transparent 78%, #0006),
    /* a tábua onde os pratos ficam de pé */
    linear-gradient(#c98a55 0 1.5px, #8f5630 1.5px 6px, #1d0f07 6px 8px) 0 calc(100% - 21px) / 100% 8px
      no-repeat,
    repeating-linear-gradient(90deg, #4a2714 0 54px, #2f170a 54px 56px);
}

.shelf::-webkit-scrollbar {
  display: none;
}

.shelf-meal {
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: flex-end;
  gap: 8px;
  min-width: 0;
  padding: 0;
  color: #e0c698;
}

.shelf-meal svg {
  width: var(--plate);
  height: var(--plate);
}

.shelf-meal.is-now svg {
  width: calc(var(--plate) * 1.18);
  height: calc(var(--plate) * 1.18);
}

/* a luz de quem está na vez */
.shelf-meal.is-now::after {
  content: '';
  position: absolute;
  inset: 6px -14px 16px;
  z-index: -1;
  background: radial-gradient(closest-side, #ffc860a0, transparent);
  pointer-events: none;
}

.shelf-meal span {
  overflow: hidden;
  max-width: 100%;
  height: 21px;
  font: 500 0.72rem/19px var(--font-guild-body);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.shelf-meal i {
  font-style: normal;
}

.shelf-meal.is-now span {
  color: #ffe2a0;
  font-weight: 700;
}

.shelf-meal:focus-visible {
  outline: 3px solid #ffd98a;
  outline-offset: -3px;
}

@media (max-height: 780px) {
  .shelf {
    --plate: 46px;
  }
}

@media (max-width: 380px) {
  .shelf-meal i {
    display: none;
  }
}
</style>
