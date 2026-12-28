<template>
  <CityMap :game-on="gameOn" />
</template>

<script setup lang="ts">
import CityMap from '~/features/city/components/CityMap.vue';
import { useGameOn } from '~/composables/useGameSwitch';

const gameOn = useGameOn();
</script>
