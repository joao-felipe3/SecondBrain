<!-- Um dia do cardápio com os nomes: o prato, a hora e o lugar de cada refeição. -->
<template>
  <PhoneAcademyBottom :title="dayTitle(date, today)" @close="$emit('close')">
    <p class="lf-small day-sub">{{ chosen }} de {{ slots.length }} pratos escolhidos</p>
    <ul class="hp-meals">
      <li v-for="slot in slots" :key="slot.id">
        <button type="button" class="hp-meal" @click="$emit('pick', slot.id)">
          <PhoneMealPlate
            :tone="plateTone(slot)"
            :food="plateFood(slot)"
            :bolt="slot.activeChoice === 'planB'"
          />
          <span>
            <strong>{{ mealOf(slot) || `Escolher: ${shortLabel(slot.label).toLowerCase()}` }}</strong>
            <small>
              {{ shortLabel(slot.label) }} · {{ hourText(slot.plannedMinute) }} · {{ placeText(slot) }}
            </small>
          </span>
          <em>{{ STATE[plateTone(slot)] }}</em>
        </button>
      </li>
    </ul>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import { hourText } from '~/features/training/phoneTraining';
import type { MealPlanSlot } from '../kitchen.types';
import { dayTitle } from '../phoneHousePages';
import { mealOf, placeText, plateFood, plateTone, shortLabel } from '../phoneKitchen';
import PhoneMealPlate from './PhoneMealPlate.vue';
import './PhoneHousePages.css';

const props = defineProps<{ date: string; today: string; slots: MealPlanSlot[] }>();
defineEmits<{ close: []; pick: [id: string] }>();

const chosen = computed(() => props.slots.filter((slot) => mealOf(slot)).length);
const STATE = { done: 'comido', skipped: 'mudou', planned: '›', empty: '›' };
</script>

<style scoped>
.day-sub {
  margin-top: -6px;
}
</style>
