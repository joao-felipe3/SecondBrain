<!-- A ficha de uma receita: o que leva, como se faz e o que dá para fazer com ela. -->
<template>
  <PhoneAcademyBottom :title="recipe.title" close-text="" @close="$emit('close')">
    <div class="who">
      <PhoneMealPlate tone="planned" :food="foodOf(recipe.title) ?? 'lunch'" :bolt="recipe.isPlanB" />
      <div>
        <p class="lf-small">
          {{ recipeLine(recipe)
          }}<template v-if="!numberless && recipe.estimatedCostBrl !== null">
            · R$ {{ recipe.estimatedCostBrl.toLocaleString('pt-BR') }}
          </template>
        </p>
        <ul class="tp-tags">
          <li v-for="tag in recipeTags(recipe)" :key="tag">{{ tag }}</li>
        </ul>
      </div>
    </div>
    <p v-if="clash.length" class="lf-notice is-error">Tem {{ clash.join(', ') }}, do seu perfil.</p>

    <template v-if="recipe.ingredients.length">
      <h3 class="lf-heading">Ingredientes</h3>
      <div class="hp-facts">
        <p v-for="(item, i) in recipe.ingredients" :key="i">
          {{ item.name }} <strong>{{ item.quantity ? amount(item) : 'a gosto' }}</strong>
        </p>
      </div>
    </template>
    <template v-if="steps.length">
      <h3 class="lf-heading">Preparo</h3>
      <ol class="hp-steps">
        <li v-for="(step, i) in steps" :key="i">
          <span>{{ step }}</span>
        </li>
      </ol>
    </template>

    <div class="lf-row">
      <button type="button" class="lf-plain" @click="$emit('edit')">Editar</button>
      <button type="button" class="lf-go" :disabled="busy" @click="$emit('place')">
        Pôr no cardápio
      </button>
    </div>
    <div class="links">
      <button type="button" class="is-danger" :disabled="busy" @click="$emit('remove')">Excluir</button>
      <button type="button" @click="$emit('close')">Fechar</button>
    </div>
  </PhoneAcademyBottom>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import type { NutritionRecipe } from '../kitchen.types';
import { recipeSteps, recipeTags } from '../phoneHousePages';
import { amount, foodOf, recipeLine } from '../phoneKitchen';
import PhoneMealPlate from './PhoneMealPlate.vue';
import './PhoneHousePages.css';

const props = defineProps<{
  recipe: NutritionRecipe;
  clash: string[];
  numberless: boolean;
  busy: boolean;
}>();
defineEmits<{ close: []; edit: []; place: []; remove: [] }>();
const steps = computed(() => recipeSteps(props.recipe.instructions));
</script>

<style scoped>
.who {
  display: flex;
  gap: 13px;
  align-items: center;
}

.who .plate {
  width: 58px;
  height: 58px;
}

.who > div {
  display: grid;
  flex: 1;
  gap: 6px;
}

.links {
  display: flex;
  justify-content: space-around;
}

.links button {
  min-height: 44px;
  padding: 0 14px;
  color: #6d4c2c;
  font: 500 0.86rem var(--font-guild-body);
}

.links .is-danger {
  color: #9a2413;
  font-weight: 600;
}

.hp-facts > * {
  min-height: 34px;
}
</style>
