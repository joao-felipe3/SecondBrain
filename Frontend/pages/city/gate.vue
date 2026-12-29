<template>
  <CityGateScene :game-on="gameOn" />
</template>

<script setup lang="ts">
import CityGateScene from '~/features/city/components/CityGateScene.vue';
import { useGameOn } from '~/composables/useGameSwitch';

const gameOn = useGameOn();
</script>
