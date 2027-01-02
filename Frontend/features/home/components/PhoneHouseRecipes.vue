<!-- As receitas no celular: procurar, filtrar, abrir a ficha e levar um prato para o cardápio. -->
<template>
  <PhoneAcademyPage
    title="Receitas"
    :sub="recipeStatus(recipes.length)"
    art="house-recipes"
    back-label="Voltar à Casa"
    @close="$emit('close')"
  >
    <template v-if="recipes.length" #top>
      <label class="find">
        <Search :size="17" aria-hidden="true" />
        <input
          v-model="search"
          class="lf-input"
          type="search"
          enterkeyhint="search"
          aria-label="Buscar receita"
          placeholder="Prato ou ingrediente"
        />
      </label>
      <div class="tp-chips filters" role="group" aria-label="Tipo de receita">
        <button
          v-for="item in RECIPE_FILTERS"
          :key="item.id"
          type="button"
          :aria-pressed="filter === item.id"
          @click="filter = item.id"
        >
          {{ item.label }}
        </button>
      </div>
    </template>

    <p v-if="loading && !recipes.length" class="lf-text">Buscando as receitas…</p>
    <div v-else-if="!recipes.length" class="lf-blank">
      <PhoneHouseMedal name="book" />
      <p>
        <strong>Nenhuma receita ainda</strong>
        Comece por um prato que você já sabe fazer. Ele entra no cardápio com um toque.
      </p>
    </div>
    <ul v-else-if="found.length" class="hp-meals">
      <li v-for="recipe in found" :key="recipe.id">
        <button type="button" class="hp-meal" @click="openId = recipe.id">
          <PhoneMealPlate
            tone="planned"
            :food="foodOf(recipe.title) ?? 'lunch'"
            :bolt="recipe.isPlanB"
          />
          <span>
            <strong>{{ recipe.title }}</strong>
            <small>{{ line(recipe) }}</small>
          </span>
          <em>›</em>
        </button>
      </li>
    </ul>
    <p v-else class="lf-text lf-center none">Nenhuma receita assim.</p>

    <template #foot>
      <button type="button" class="lf-go" @click="view = 'new'">+ Nova receita</button>
    </template>

    <PhoneRecipeForm
      v-if="view === 'new' || (view === 'edit' && open)"
      :recipe="view === 'edit' ? open : undefined"
      :numberless="numberless"
      :busy="busy"
      :error="error"
      :save="save"
      @close="view = ''"
    />
    <PhoneRecipePlace
      v-else-if="view === 'place' && open"
      :recipe="open"
      :kitchen="kitchen"
      @close="view = ''"
      @placed="leave"
    />
    <PhoneRecipeCard
      v-else-if="open"
      :recipe="open"
      :clash="clashes(open, profile)"
      :numberless="numberless"
      :busy="busy"
      @close="openId = ''"
      @edit="view = 'edit'"
      @place="view = 'place'"
      @remove="removeOpen"
    />
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { Search } from 'lucide-vue-next';
import { askConfirm } from '~/composables/ui/useConfirm';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import '~/features/training/components/PhoneTrainingPages.css';
import type { useKitchen } from '../composables/useKitchen';
import type { NutritionRecipe } from '../kitchen.types';
import { findRecipes, RECIPE_FILTERS, type RecipeFilter } from '../phoneHousePages';
import { clashes, foodOf, recipeStatus } from '../phoneKitchen';
import PhoneHouseMedal from './PhoneHouseMedal.vue';
import PhoneMealPlate from './PhoneMealPlate.vue';
import PhoneRecipeCard from './PhoneRecipeCard.vue';
import PhoneRecipeForm from './PhoneRecipeForm.vue';
import PhoneRecipePlace from './PhoneRecipePlace.vue';
import './PhoneHousePages.css';

// a Casa entrega as mesmas peças a todas as páginas; as que esta não usa não viram atributo do HTML
defineOptions({ inheritAttrs: false });
const props = defineProps<{ kitchen: ReturnType<typeof useKitchen> }>();
defineEmits<{ close: [] }>();
const { recipes, profile, loading, busy, error, createRecipe, updateRecipe, deleteRecipe } =
  props.kitchen;
const numberless = computed(() => profile.value?.numberlessMode === true);

const search = ref('');
const filter = ref<RecipeFilter>('all');
const found = computed(() => findRecipes(recipes.value, search.value, filter.value));

function line(recipe: NutritionRecipe): string {
  const portions = `${recipe.servings} ${recipe.servings === 1 ? 'porção' : 'porções'}`;
  const extra = recipe.isPlanB ? 'Plano B' : recipe.canFreeze ? 'congela' : recipe.portable && 'marmita';
  return [`${recipe.prepMinutes} min`, portions, extra].filter(Boolean).join(' · ');
}

const openId = ref('');
const open = computed(() => recipes.value.find((recipe) => recipe.id === openId.value));
const view = ref<'' | 'new' | 'edit' | 'place'>('');
function leave() {
  view.value = '';
  openId.value = '';
}

const save = (payload: Partial<NutritionRecipe>) =>
  view.value === 'edit' ? updateRecipe(openId.value, payload) : createRecipe(payload);

async function removeOpen() {
  const recipe = open.value;
  if (!recipe) return;
  const sure = await askConfirm({
    title: 'Excluir esta receita?',
    message: `"${recipe.title}" sai da lista. No cardápio, o nome do prato continua.`,
    confirmText: 'Excluir',
    danger: true,
  });
  if (sure && (await deleteRecipe(recipe.id))) openId.value = '';
}
</script>

<style scoped>
.find {
  position: relative;
  display: block;
  color: #8a5f2c;
}

.find svg {
  position: absolute;
  top: 15px;
  left: 13px;
}

.find .lf-input {
  padding-left: 40px;
}

.filters {
  flex-wrap: nowrap;
  margin-top: 10px;
}

.none {
  padding: 26px 0;
}
</style>
