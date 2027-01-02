<!-- Os produtos de um setor: num caixote da barraca, com quantos faltam, ou num medalhão pequeno nas listas. -->
<template>
  <svg
    :viewBox="crate ? '-34 -32 68 60' : '-34 -32 68 68'"
    class="goods"
    :class="{ 'is-crate': crate, 'is-empty': crate && !crate.missing }"
    aria-hidden="true"
  >
    <template v-if="crate">
      <ellipse cy="24" rx="31" ry="4" class="goods-shade" />
      <!-- eslint-disable-next-line vue/no-v-html -- desenho fixo de marketGoods.ts -->
      <g class="goods-pile" v-html="GOODS[aisle]" />
      <path d="M-29 0H29L26.5 23H-26.5z" fill="#b57a45" />
      <path d="M-28.5 7.5H28.5M-27.5 15.5H27.5" class="goods-planks" />
      <path d="M-27 2H27" class="goods-rim" />
      <g v-if="crate.missing" class="goods-count">
        <circle cy="12" r="10.5" />
        <text y="12.5">{{ crate.missing > 99 ? '99+' : crate.missing }}</text>
      </g>
      <g v-else-if="crate.done" class="goods-done">
        <circle cy="12" r="10" />
        <path d="M-4.2 12l3.4 3.8L4.6 8.300" />
      </g>
    </template>
    <template v-else>
      <circle cy="2" r="32" fill="#f1e2c2" />
      <circle cy="2" r="28.5" class="goods-ring" />
      <!-- eslint-disable-next-line vue/no-v-html -- desenho fixo de marketGoods.ts -->
      <g transform="translate(0 15) scale(0.86)" v-html="GOODS[aisle]" />
    </template>
  </svg>
</template>

<script setup lang="ts">
import type { GroceryAisle } from '~/features/home/kitchen.types';
import type { Crate } from '../phoneMarket';
import { GOODS } from './marketGoods';

defineProps<{ aisle: GroceryAisle; crate?: Crate }>();
</script>

<style scoped>
.goods {
  flex: none;
  width: var(--goods, 42px);
  height: var(--goods, 42px);
  overflow: visible;
  stroke: #3a1d0b;
  stroke-width: 1.5;
  stroke-linejoin: round;
}

.goods.is-crate {
  height: auto;
}

.goods-shade {
  fill: #0006;
  stroke: none;
}

.is-empty .goods-pile {
  opacity: 0.45;
}

.goods-planks {
  stroke-width: 1.2;
  opacity: 0.7;
}

.goods-rim {
  stroke: #dca56b;
}

.goods-ring {
  fill: none;
  stroke: #c99748;
  stroke-width: 2.2;
}

.goods-count circle {
  fill: #fff0cf;
}

.goods-count text {
  fill: #4b2a10;
  stroke: none;
  font: 700 11.5px var(--font-guild-body);
  text-anchor: middle;
  dominant-baseline: central;
}

.is-now .goods-count circle {
  fill: #a33322;
}

.is-now .goods-count text {
  fill: #fff0cf;
}

.goods-done circle {
  fill: #3f7f4c;
  stroke: #e5d08a;
  stroke-width: 1.8;
}

.goods-done path {
  fill: none;
  stroke: #fff6dc;
  stroke-width: 2.6;
  stroke-linecap: round;
}
</style>
