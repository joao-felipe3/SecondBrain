<!-- A despensa no celular: o que tem em casa por lugar, com o que vence logo em cima e uma receita que o aproveita. -->
<template>
  <PhoneAcademyPage
    title="Despensa"
    :sub="all.length ? `${plural(all.length, 'item', 'itens')} em casa` : 'Vazia'"
    art="market-pantry"
    back-label="Voltar ao Mercado"
    @close="$emit('close')"
  >
    <template v-if="all.length" #top>
      <div class="tp-chips is-sliding" role="group" aria-label="Mostrar">
        <button
          v-for="chip in chips"
          :key="chip.id"
          type="button"
          :aria-pressed="filter === chip.id"
          @click="filter = chip.id"
        >
          {{ chip.label }}
        </button>
      </div>
    </template>

    <p v-if="!pantry" class="lf-text">{{ loading ? 'Abrindo a despensa…' : 'A despensa não abriu.' }}</p>
    <div v-else-if="!all.length" class="lf-blank">
      <PhoneMarketMedal name="jars" />
      <p>
        <strong>Despensa vazia</strong>
        O que você marca na lista de compras entra aqui. O que já tem em casa sai da conta da lista.
      </p>
    </div>
    <template v-else>
      <button v-if="ideas[0]" type="button" class="hp-line" @click="sheet = 'ideas'">
        <PhoneMarketMedal name="cauldron" />
        <span>
          <strong>{{ ideas[0].recipeTitle }}</strong>
          <small>Aproveita {{ listText(ideas[0].matchedIngredients).toLowerCase() }}</small>
        </span>
        <i aria-hidden="true">›</i>
      </button>
      <section v-for="group in groups" :key="group.id" class="mk-group">
        <h3 class="lf-heading">
          {{ group.label }} <small>{{ group.items.length }}</small>
        </h3>
        <ul class="mk-rows">
          <li v-for="item in group.items" :key="item.id">
            <button type="button" class="mk-line" @click="openId = item.id">
              <PhoneGoods :aisle="item.aisle" />
              <span>
                <strong>{{ item.name }}</strong>
                <small>{{ pantryLine(item) }}</small>
              </span>
              <b v-if="pantryTag(item).text" class="mk-tag" :class="`is-${pantryTag(item).tone}`">
                {{ pantryTag(item).text }}
              </b>
              <i v-else class="mk-go" aria-hidden="true">›</i>
            </button>
          </li>
        </ul>
      </section>
      <p v-if="!groups.length" class="lf-text lf-center">
        {{ filter === 'low' ? 'Nada acabando.' : 'Nada vence nos próximos dias.' }}
      </p>
    </template>

    <template #foot>
      <button type="button" class="lf-go" @click="sheet = 'new'">+ Item na despensa</button>
    </template>

    <PhonePantryForm
      v-if="open || sheet === 'new'"
      :key="openId"
      :item="open"
      :market="market"
      @close="close"
    />
    <PhoneRecipePlace
      v-else-if="recipe"
      :recipe="recipe"
      :kitchen="kitchen"
      @close="recipeId = ''"
      @placed="placed"
    />
    <PhoneAcademyBottom v-else-if="sheet === 'ideas'" title="Para aproveitar" @close="sheet = ''">
      <p class="lf-small">Receitas suas que usam o que vence logo ou está acabando.</p>
      <ul class="hp-meals">
        <li v-for="idea in ideas" :key="idea.recipeId">
          <button
            type="button"
            class="hp-meal"
            :disabled="!kitchen.recipes.value.some((one) => one.id === idea.recipeId)"
            @click="recipeId = idea.recipeId"
          >
            <PhoneMealPlate tone="planned" :food="foodOf(idea.recipeTitle) ?? 'lunch'" />
            <span>
              <strong>{{ idea.recipeTitle }}</strong>
              <small>{{ idea.prepMinutes }} min · usa {{ listText(idea.matchedIngredients) }}</small>
            </span>
            <em>pôr no cardápio ›</em>
          </button>
        </li>
      </ul>
    </PhoneAcademyBottom>
  </PhoneAcademyPage>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import PhoneAcademyBottom from '~/features/academy/components/PhoneAcademyBottom.vue';
import PhoneAcademyPage from '~/features/academy/components/PhoneAcademyPage.vue';
import PhoneMealPlate from '~/features/home/components/PhoneMealPlate.vue';
import PhoneRecipePlace from '~/features/home/components/PhoneRecipePlace.vue';
import type { useKitchen } from '~/features/home/composables/useKitchen';
import { foodOf } from '~/features/home/phoneKitchen';
import { listText, plural } from '~/features/training/phoneTrainingPages';
import type { useMarketPrep } from '../composables/useMarketPrep';
import { pantryFits, pantryGroups, pantryLine, pantryTag, type PantryFilter } from '../phoneMarket';
import PhoneGoods from './PhoneGoods.vue';
import PhoneMarketMedal from './PhoneMarketMedal.vue';
import PhonePantryForm from './PhonePantryForm.vue';
import './PhoneMarket.css';

// o Mercado entrega as mesmas peças a todas as páginas; as que esta não usa não viram atributo do HTML
defineOptions({ inheritAttrs: false });
const props = defineProps<{
  market: ReturnType<typeof useMarketPrep>;
  kitchen: ReturnType<typeof useKitchen>;
}>();
defineEmits<{ close: [] }>();
const { pantry, loading, notice } = props.market;

const all = computed(() => pantry.value?.items ?? []);
const ideas = computed(() => pantry.value?.suggestedRecipes ?? []);
const filter = ref<PantryFilter>('all');
const groups = computed(() => pantryGroups(all.value, filter.value));
const count = (id: PantryFilter) => all.value.filter(pantryFits[id]).length;
const chips = computed<Array<{ id: PantryFilter; label: string }>>(() => [
  { id: 'all', label: 'Tudo' },
  { id: 'expiring', label: `Vence logo · ${count('expiring')}` },
  { id: 'low', label: `Acabando · ${count('low')}` },
]);

const openId = ref('');
const open = computed(() => all.value.find((item) => item.id === openId.value));
const sheet = ref<'' | 'new' | 'ideas'>('');
function close() {
  openId.value = '';
  sheet.value = '';
}

const recipeId = ref('');
const recipe = computed(() => props.kitchen.recipes.value.find((one) => one.id === recipeId.value));
function placed() {
  const title = recipe.value?.title;
  recipeId.value = '';
  sheet.value = '';
  notice.value = `${title} está no cardápio. Para somar os ingredientes, refaça a lista em Opções.`;
}
</script>
