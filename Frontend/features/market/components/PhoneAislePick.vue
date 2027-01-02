<!-- Em que parte do mercado fica: um botão por setor. -->
<template>
  <fieldset class="mk-aisles">
    <legend>Onde fica no mercado</legend>
    <button
      v-for="aisle in AISLES"
      :key="aisle.id"
      type="button"
      :aria-pressed="aisle.id === modelValue"
      @click="$emit('update:modelValue', aisle.id)"
    >
      <PhoneGoods :aisle="aisle.id" />{{ aisle.label }}
    </button>
  </fieldset>
</template>

<script setup lang="ts">
import type { GroceryAisle } from '~/features/home/kitchen.types';
import { AISLES } from '../phoneMarket';
import PhoneGoods from './PhoneGoods.vue';
import './PhoneMarket.css';

defineProps<{ modelValue: GroceryAisle }>();
defineEmits<{ 'update:modelValue': [aisle: GroceryAisle] }>();
</script>
