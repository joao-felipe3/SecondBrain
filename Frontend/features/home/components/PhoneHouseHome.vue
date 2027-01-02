<!--
  A Casa no celular: a Cozinha no alto, os pratos do dia na prateleira, o cartão da refeição da vez e os lugares da
  casa, cada um com a situação dele. O topo, o cartão e o índice usam o mesmo desenho do Campo de Treino.
-->
<template>
  <div class="training-hall">
    <header class="academy-top">
      <div class="top-scene" aria-hidden="true"><div class="top-art is-kitchen" /></div>
      <NuxtLink to="/city" class="top-back"><span aria-hidden="true">‹</span> Mapa</NuxtLink>
      <button type="button" class="top-back top-profile" @click="$emit('open', 'profile')">
        <PhoneHouseMedal name="apron" /> Perfil
      </button>
      <div class="top-beam">
        <h1 class="top-plate">Casa</h1>
      </div>
      <PhoneMealShelf :slots="slots" :current="current?.id ?? null" @pick="$emit('pick', $event)" />
      <div class="top-board" aria-hidden="true" />
    </header>

    <div class="academy-index">
      <section class="trail-card" aria-label="Refeição da vez">
        <div class="meal-head">
          <div>
            <p class="day-when">{{ card.when }}</p>
            <h2 class="trail-title">{{ card.title }}</h2>
          </div>
          <PhoneHouseMedal :name="card.medal" />
        </div>

        <ul v-if="current" class="meal-facts">
          <li v-for="fact in facts" :key="fact.text">
            <svg viewBox="0 0 16 16" aria-hidden="true"><path :d="ICONS[fact.icon]" /></svg>
            {{ fact.text }}
          </li>
        </ul>

        <div v-if="card.main" class="day-actions">
          <button type="button" class="trail-go" :disabled="busy" @click="card.main.run()">
            <svg v-if="card.main.tick" class="go-tick" viewBox="0 0 16 14" aria-hidden="true">
              <path d="M2 7.5L6 11.5L14 2" />
            </svg>
            {{ card.main.text }}
          </button>
          <button
            v-if="card.side"
            type="button"
            class="trail-go is-plain"
            :disabled="busy"
            @click="card.side.run()"
          >
            <svg v-if="card.side.bolt" class="go-bolt" viewBox="0 0 13 16" aria-hidden="true">
              <path d="M7.5 1L1.5 9H6L5 15L11.5 6.5H7z" />
            </svg>
            {{ card.side.text }}
          </button>
        </div>

        <p v-if="note.text" class="day-note" :class="{ 'is-warning': note.warning }">{{ note.text }}</p>
      </section>

      <h3 class="index-heading">Sua cozinha</h3>

      <nav class="index-grid" aria-label="Sua casa">
        <button
          v-for="tile in tiles"
          :key="tile.id"
          type="button"
          class="index-tile"
          :data-tool="tile.id"
          @click="$emit('open', tile.id)"
        >
          <PhoneHouseMedal :name="tile.medal" />
          <span class="tile-text">
            <span class="tile-title">{{ tile.title }}</span>
            <span class="tile-status">{{ tile.status }}</span>
          </span>
        </button>
        <NuxtLink to="/market" class="index-tile">
          <PhoneHouseMedal name="basket" />
          <span class="tile-text">
            <span class="tile-title">Mercado</span>
            <span class="tile-status">lista e estoque</span>
          </span>
        </NuxtLink>
        <NuxtLink
          v-if="!roomPaused"
          to="/home/room"
          class="index-tile"
          :class="{ 'is-hot': roomReminder }"
          data-room-wing="true"
        >
          <PhoneHouseMedal name="lantern" />
          <span class="tile-text">
            <span class="tile-title">Quarto</span>
            <span class="tile-status">{{ roomReminder ? 'um lembrete' : 'diário, a sós' }}</span>
          </span>
        </NuxtLink>
      </nav>
    </div>
  </div>
</template>

<script lang="ts">
/** as abas da Cozinha que a Casa abre */
export type HouseTool = 'plan' | 'recipes' | 'profile' | 'intake' | 'review';
</script>

<script setup lang="ts">
import { computed } from 'vue';
import type { HealthProfile, MealPlanSlot, NutritionRecipe, WeeklyMealPlan } from '../kitchen.types';
import {
  currentSlot,
  daySlots,
  fittingRecipes,
  logStatus,
  mealOf,
  placeText,
  planStatus,
  recipeStatus,
  whenText,
} from '../phoneKitchen';
import PhoneHouseMedal, { type HouseMedal } from './PhoneHouseMedal.vue';
import PhoneMealShelf from './PhoneMealShelf.vue';

const props = defineProps<{
  plan: WeeklyMealPlan | null;
  recipes: NutritionRecipe[];
  profile: HealthProfile | null;
  today: string;
  /** os minutos desde a meia-noite */
  minute: number;
  logged: number;
  roomPaused: boolean;
  roomReminder: boolean;
  loading: boolean;
  busy: boolean;
}>();
const emit = defineEmits<{
  open: [tool: HouseTool];
  pick: [slotId: string];
  ate: [slot: MealPlanSlot];
  'plan-b': [slot: MealPlanSlot];
  /** escolher ou trocar o prato */
  change: [slotId: string];
  other: [slotId: string];
  retry: [];
}>();

const slots = computed(() => daySlots(props.plan, props.today));
const current = computed(() => currentSlot(slots.value, props.minute));

interface Action {
  text: string;
  tick?: boolean;
  bolt?: boolean;
  run: () => void;
}
interface MealCard {
  when: string;
  title: string;
  medal: HouseMedal;
  main?: Action;
  side?: Action;
}

const card = computed<MealCard>(() => {
  const slot = current.value;
  if (slot) {
    const when = whenText(slot, props.minute);
    const title = mealOf(slot);
    if (!title) {
      return {
        when,
        title: 'Nada escolhido ainda',
        medal: 'plate',
        main: { text: 'Escolher', run: () => emit('change', slot.id) },
        side: { text: 'Comi outra coisa', run: () => emit('other', slot.id) },
      };
    }
    const swapped = slot.activeChoice === 'planB';
    return {
      when,
      title,
      medal: 'cauldron',
      main: { text: 'Comi', tick: true, run: () => emit('ate', slot) },
      side:
        swapped || slot.planBTitle
          ? {
              text: swapped ? 'Voltar ao plano' : 'Plano B',
              bolt: !swapped,
              run: () => emit('plan-b', slot),
            }
          : { text: 'Mudar', run: () => emit('change', slot.id) },
    };
  }
  if (!props.plan) {
    return props.loading
      ? { when: 'Hoje', title: 'Acendendo o fogo…', medal: 'cauldron' }
      : {
          when: 'Hoje',
          title: 'A Cozinha não abriu',
          medal: 'plate',
          main: { text: 'Tentar de novo', run: () => emit('retry') },
        };
  }
  if (!slots.value.length) {
    return {
      when: 'Hoje',
      title: 'Nenhuma refeição marcada',
      medal: 'plate',
      main: { text: 'Ver o cardápio', run: () => emit('open', 'plan') },
    };
  }
  return {
    when: 'Hoje',
    title: 'As refeições do dia já foram',
    medal: 'cauldron',
    main: { text: 'Ver o que comi', run: () => emit('open', 'intake') },
  };
});

const ICONS = {
  home: 'M2 7.5L8 2l6 5.5M4 6.5V14h8V6.5',
  bag: 'M2 5.5h12v8H2zM5.5 5.5V3h5v2.5M2 9h12',
  clock: 'M8 1.7a6.3 6.3 0 1 0 .01 0zM8 4.5V8l2.5 1.5',
  fire: 'M8 1.5C9 5 12.5 6.5 12.5 10A4.5 4.5 0 0 1 3.5 10C3.5 7.5 5 6.5 5.5 4.5C7 5.5 7.3 6.5 7.3 7.5C8.3 6 8.6 3.5 8 1.5z',
  cold: 'M8 1.5v13M2.4 4.8l11.2 6.4M13.6 4.8L2.4 11.2',
  pot: 'M3 6h10v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM2 6h12M6 3.5h4',
} as const;

const facts = computed<Array<{ icon: keyof typeof ICONS; text: string }>>(() => {
  const slot = current.value;
  if (!slot) return [];
  return [
    { icon: slot.location === 'home' ? 'home' : 'bag', text: placeText(slot) },
    { icon: 'clock', text: `${slot.availableMinutes} min` },
    slot.status === 'prepared'
      ? { icon: 'pot', text: 'já está pronta' }
      : slot.canReheat
        ? { icon: 'fire', text: 'dá para esquentar' }
        : { icon: 'cold', text: 'sem esquentar' },
  ];
});

const note = computed<{ text: string; warning?: boolean }>(() => {
  const slot = current.value;
  if (!slot) return { text: '' };
  if (!mealOf(slot)) {
    const n = fittingRecipes(props.recipes, slot, props.profile).length;
    if (!n) return { text: '' };
    return { text: n === 1 ? '1 receita sua cabe aqui.' : `${n} receitas suas cabem aqui.` };
  }
  if (slot.warnings[0]) return { text: slot.warnings[0].message, warning: true };
  if (slot.activeChoice === 'planB') {
    return { text: slot.mealTitle ? `No lugar de ${slot.mealTitle}` : '' };
  }
  if (slot.planBTitle) return { text: `Plano B: ${slot.planBTitle}` };
  return { text: slot.notes };
});

interface Tile {
  id: HouseTool;
  medal: HouseMedal;
  title: string;
  status: string;
}
const tiles = computed<Tile[]>(() => [
  { id: 'plan', medal: 'labels', title: 'Cardápio', status: planStatus(props.plan) },
  { id: 'intake', medal: 'plate', title: 'O que comi', status: logStatus(props.logged) },
  { id: 'recipes', medal: 'book', title: 'Receitas', status: recipeStatus(props.recipes.length) },
  { id: 'review', medal: 'scales', title: 'Revisão', status: 'desta semana' },
]);
</script>

<style scoped src="~/features/academy/components/PhoneAcademyTop.css"></style>
<style scoped src="~/features/academy/components/PhoneAcademyIndex.css"></style>
<style scoped src="~/features/training/components/PhoneTrainingHome.css"></style>
<style scoped src="./PhoneHouseHome.css"></style>
