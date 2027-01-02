<!--
  O Mercado no celular: a barraca com um caixote por setor, o cartão das compras da semana e os quatro lugares de sempre.
  O topo, o cartão e o índice usam o mesmo desenho da Casa e do Campo de Treino.
-->
<template>
  <div class="training-hall">
    <header class="academy-top">
      <div class="top-scene" aria-hidden="true"><div class="top-art is-market" /></div>
      <NuxtLink to="/city" class="top-back"><span aria-hidden="true">‹</span> Mapa</NuxtLink>
      <NuxtLink to="/home" class="top-back top-profile"><PhoneMarketMedal name="house" /> Casa</NuxtLink>
      <div class="top-beam">
        <h1 class="top-plate">Mercado</h1>
      </div>
      <PhoneMarketStall :crates="crates(items)" @pick="$emit('list', $event)" />
      <div class="top-board" aria-hidden="true" />
    </header>

    <div class="academy-index">
      <section class="trail-card" aria-label="Compras da semana">
        <div class="meal-head">
          <div>
            <p class="day-when">{{ week }}</p>
            <h2 class="trail-title">{{ card.title }}</h2>
          </div>
          <PhoneMarketMedal name="basket" />
        </div>
        <div v-if="items.length" class="mk-progress">
          <span class="mk-bar"><i :style="{ width: `${(taken / items.length) * 100}%` }" /></span>
          <span>
            <b>{{ taken }}</b> de {{ items.length }} no carrinho
          </span>
        </div>
        <div v-if="card.main" class="day-actions">
          <button type="button" class="trail-go" :disabled="busy" @click="card.main.run()">
            {{ card.main.text }}
          </button>
          <button v-if="card.side" type="button" class="trail-go is-plain" @click="card.side.run()">
            {{ card.side.text }}
          </button>
        </div>
        <p v-if="next" class="day-note">
          <span class="mk-next">
            <b>{{ next.lead }}:</b> {{ next.names }}
          </span>
        </p>
        <p v-else-if="card.note" class="day-note">{{ card.note }}</p>
      </section>

      <h3 class="index-heading">Em casa</h3>

      <nav class="index-grid" aria-label="Partes do Mercado">
        <button
          v-for="tile in tiles"
          :key="tile.id"
          type="button"
          class="index-tile"
          :data-tool="tile.id"
          @click="$emit('open', tile.id)"
        >
          <PhoneMarketMedal :name="tile.medal" />
          <span class="tile-text">
            <span class="tile-title">{{ tile.title }}</span>
            <span class="tile-status">{{ tile.status }}</span>
          </span>
        </button>
        <NuxtLink :to="{ path: '/home', query: { tool: 'plan' } }" class="index-tile">
          <PhoneMarketMedal name="house" />
          <span class="tile-text">
            <span class="tile-title">Cardápio</span>
            <span class="tile-status">{{ menu }}</span>
          </span>
        </NuxtLink>
      </nav>
    </div>
  </div>
</template>

<script lang="ts">
export type MarketTool = 'pantry' | 'cook' | 'reminders';
</script>

<script setup lang="ts">
import { computed } from 'vue';
import type { GroceryAisle } from '~/features/home/kitchen.types';
import type { ShoppingListItem } from '../market.types';
import { crates, nextAisle } from '../phoneMarket';
import PhoneMarketMedal, { type MarketMedal } from './PhoneMarketMedal.vue';
import PhoneMarketStall from './PhoneMarketStall.vue';
import './PhoneMarket.css';

const props = defineProps<{
  items: ShoppingListItem[];
  /** "Compras desta semana" */
  week: string;
  /** a lista já chegou do servidor */
  ready: boolean;
  loading: boolean;
  busy: boolean;
  toPantry: boolean;
  pantry: string;
  cook: string;
  reminders: string;
  menu: string;
}>();
const emit = defineEmits<{
  list: [aisle?: GroceryAisle];
  open: [tool: MarketTool];
  add: [];
  build: [];
  retry: [];
}>();

const taken = computed(() => props.items.filter((item) => item.checked).length);
const next = computed(() => nextAisle(props.items));

interface Action {
  text: string;
  run: () => void;
}
const card = computed<{ title: string; main?: Action; side?: Action; note?: string }>(() => {
  if (!props.ready) {
    return props.loading
      ? { title: 'Montando a barraca…' }
      : { title: 'O Mercado não abriu', main: { text: 'Tentar de novo', run: () => emit('retry') } };
  }
  const add = { text: '+ Item', run: () => emit('add') };
  const list = { text: 'Abrir a lista', run: () => emit('list') };
  if (!props.items.length) {
    return {
      title: 'Nada na lista',
      main: { text: 'Montar pelo cardápio', run: () => emit('build') },
      side: add,
      note: 'A lista soma os ingredientes das receitas que estão no cardápio.',
    };
  }
  const missing = props.items.length - taken.value;
  if (missing) {
    return { title: missing === 1 ? 'Falta 1 item' : `Faltam ${missing} itens`, main: list, side: add };
  }
  return {
    title: 'Tudo no carrinho',
    main: { text: 'Dia de cozinhar', run: () => emit('open', 'cook') },
    side: list,
    note: props.toPantry ? 'O que você marcou já está na despensa.' : '',
  };
});

const tiles = computed<Array<{ id: MarketTool; medal: MarketMedal; title: string; status: string }>>(
  () => [
    { id: 'pantry', medal: 'jars', title: 'Despensa', status: props.pantry },
    { id: 'cook', medal: 'cauldron', title: 'Cozinhar', status: props.cook },
    { id: 'reminders', medal: 'lantern', title: 'Lembretes', status: props.reminders },
  ],
);
</script>

<style scoped src="~/features/academy/components/PhoneAcademyTop.css"></style>
<style scoped src="~/features/academy/components/PhoneAcademyIndex.css"></style>
<style scoped src="~/features/training/components/PhoneTrainingHome.css"></style>
<style scoped src="~/features/home/components/PhoneHouseHome.css"></style>
<style scoped>
.academy-top {
  --rack: 138px;
}

.top-art.is-market {
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  transform: none;
  background: url(/imagens/phone/market-stall.webp) 50% 60% / cover;
}

.mk-progress {
  margin-top: 8px;
}

.mk-next {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  line-clamp: 2;
}

.mk-next b {
  color: #4b3018;
}

@media (max-height: 780px) {
  .academy-top {
    --rack: 106px;
  }

  .mk-next {
    -webkit-line-clamp: 1;
    line-clamp: 1;
  }
}
</style>
